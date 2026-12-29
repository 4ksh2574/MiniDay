import { useEffect, useRef } from 'react';
import { mixHex, normalizeHexColor } from '../config/celebrationConfig';

interface TrailPoint {
  x: number;
  y: number;
}

interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  palette: string[];
  trail: TrailPoint[];
  wobblePhase: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  size: number;
  drag: number;
  gravity: number;
  glitter: boolean;
  glitterPhase: number;
  trail: TrailPoint[];
}

interface BurstFlash {
  x: number;
  y: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
}

interface GrandFireworksProps {
  active?: boolean;
  volleySignal?: number;
  intensity?: 'steady' | 'finale';
  accentColor?: string;
  onBurstSound?: () => void;
}

export function GrandFireworks({
  active = true,
  volleySignal = 0,
  intensity = 'steady',
  accentColor = '#EF4444',
  onBurstSound,
}: GrandFireworksProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rocketsRef = useRef<Rocket[]>([]);
  const sparksRef = useRef<Spark[]>([]);
  const flashesRef = useRef<BurstFlash[]>([]);
  const soundRef = useRef(onBurstSound);
  soundRef.current = onBurstSound;

  const launchSalvoRef = useRef<((count: number) => void) | null>(null);
  const lastVolleyRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cleanAccent = normalizeHexColor(accentColor, '#EF4444');
    const fireworkPalettes: string[][] = [
      [cleanAccent, mixHex(cleanAccent, '#FFFFFF', 0.58), '#FFF8EC'],
      ['#FBBF24', '#FDE68A', '#FB923C'], // rich golden willow
      ['#34D399', '#A7F3D0', '#FDE68A'], // emerald & champagne
      ['#FB7185', '#FECDD3', '#FFFDF7'], // warm rose peony
    ];

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const spawnBurst = (bx: number, by: number, palette: string[]) => {
      const styleRoll = Math.random();
      const isWillow = styleRoll < 0.34;
      const isRing = !isWillow && styleRoll < 0.65;
      const count = isWillow ? 48 : 54 + Math.floor(Math.random() * 18);

      // Soft warm atmospheric sky flash at burst apex
      flashesRef.current.push({
        x: bx,
        y: by,
        radius: 95 + Math.random() * 55,
        color: palette[0],
        life: 0,
        maxLife: 0.42,
      });

      for (let i = 0; i < count; i++) {
        const angle = isRing
          ? (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.06
          : Math.random() * Math.PI * 2;
        const speed = isRing
          ? 165 + Math.random() * 42
          : isWillow
            ? 65 + Math.random() * 185
            : 80 + Math.random() * 210;
        const color = isWillow ? (i % 3 === 0 ? '#FFF3C4' : '#FBBF24') : palette[i % palette.length];
        sparksRef.current.push({
          x: bx,
          y: by,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color,
          alpha: 1,
          life: 0,
          maxLife: isWillow ? 1.7 + Math.random() * 0.65 : 1.15 + Math.random() * 0.55,
          size: isWillow ? 1.9 : 1.6 + Math.random() * 1.4,
          drag: isWillow ? 2.15 : 1.9,
          gravity: isWillow ? 148 : 112,
          glitter: isWillow || Math.random() < 0.45,
          glitterPhase: Math.random() * Math.PI * 2,
          trail: [{ x: bx, y: by }],
        });
      }

      // Delicate inner chrysanthemum crown ring
      if (isRing) {
        const innerColor = palette[1];
        for (let i = 0; i < 18; i++) {
          const angle = (i / 18) * Math.PI * 2;
          const speed = 82 + Math.random() * 18;
          sparksRef.current.push({
            x: bx,
            y: by,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            color: innerColor,
            alpha: 1,
            life: 0,
            maxLife: 1.05 + Math.random() * 0.25,
            size: 1.7,
            drag: 2.0,
            gravity: 98,
            glitter: true,
            glitterPhase: Math.random() * Math.PI * 2,
            trail: [{ x: bx, y: by }],
          });
        }
      }

      soundRef.current?.();
    };

    const spawnRocket = (xRatio?: number) => {
      if (reducedMotion) return;
      const palette =
        fireworkPalettes[Math.floor(Math.random() * fireworkPalettes.length)];
      const ratio = xRatio ?? 0.14 + Math.random() * 0.72;
      const startX = width * ratio;
      const startY = height + 12;
      const targetY = height * (0.14 + Math.random() * 0.28);
      const distance = Math.max(140, startY - targetY);
      const gravity = 410;
      const speed = Math.sqrt(2 * gravity * distance) * (0.96 + Math.random() * 0.08);

      rocketsRef.current.push({
        x: startX,
        y: startY,
        vx: (Math.random() - 0.5) * 48,
        vy: -speed,
        targetY,
        palette,
        trail: [{ x: startX, y: startY }],
        wobblePhase: Math.random() * Math.PI * 2,
      });
    };

    launchSalvoRef.current = (count: number) => {
      if (reducedMotion) return;
      const spreads = [0.22, 0.5, 0.78];
      for (let i = 0; i < count; i++) {
        spawnRocket(spreads[i % spreads.length] + (Math.random() - 0.5) * 0.09);
      }
    };

    if (active && !reducedMotion) {
      launchSalvoRef.current(intensity === 'finale' ? 3 : 2);
    }

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let autoTimer = 0;
    const autoIntervalSec = intensity === 'finale' ? 0.95 : 1.45;

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, width, height);

      if (reducedMotion) {
        if (active) {
          const centers = [
            { x: width * 0.22, y: height * 0.26, c: cleanAccent },
            { x: width * 0.78, y: height * 0.24, c: '#FDE68A' },
            { x: width * 0.5, y: height * 0.18, c: '#FB7185' },
          ];
          for (const c of centers) {
            const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, 75);
            g.addColorStop(0, `${c.c}55`);
            g.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(c.x, c.y, 75, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        return;
      }

      if (active) {
        autoTimer += dt;
        if (autoTimer >= autoIntervalSec && rocketsRef.current.length < 6) {
          autoTimer = 0;
          spawnRocket();
        }
      }

      // Additive bloom for authentic glowing night-sky pyrotechnics
      ctx.globalCompositeOperation = 'lighter';

      // Soft sky illumination flashes
      for (let i = flashesRef.current.length - 1; i >= 0; i--) {
        const f = flashesRef.current[i];
        f.life += dt;
        if (f.life >= f.maxLife) {
          flashesRef.current.splice(i, 1);
          continue;
        }
        const t = f.life / f.maxLife;
        const alpha = (1 - t) * (1 - t) * 0.38;
        const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius * (0.7 + t * 0.5));
        grad.addColorStop(0, `${f.color}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius * (0.7 + t * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }

      // Smooth rising rockets with glowing comet ribbon trails
      for (let i = rocketsRef.current.length - 1; i >= 0; i--) {
        const r = rocketsRef.current[i];
        r.x += (r.vx + Math.sin(elapsed * 9 + r.wobblePhase) * 18) * dt;
        r.y += r.vy * dt;
        r.vy += 410 * dt;

        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 12) r.trail.shift();

        for (let t = 1; t < r.trail.length; t++) {
          const p0 = r.trail[t - 1];
          const p1 = r.trail[t];
          const frac = t / r.trail.length;
          ctx.globalAlpha = frac * 0.68;
          ctx.strokeStyle = t > r.trail.length - 4 ? '#FFFDF5' : r.palette[0];
          ctx.lineWidth = 1.2 + frac * 1.9;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        ctx.fillStyle = '#FFFDF5';
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.4, 0, Math.PI * 2);
        ctx.fill();

        if (r.vy >= -24 || r.y <= r.targetY) {
          spawnBurst(r.x, r.y, r.palette);
          rocketsRef.current.splice(i, 1);
        }
      }

      // Long tapering glowing ember trails (peony, chrysanthemum, golden willow)
      for (let i = sparksRef.current.length - 1; i >= 0; i--) {
        const s = sparksRef.current[i];
        s.life += dt;
        if (s.life >= s.maxLife) {
          sparksRef.current.splice(i, 1);
          continue;
        }

        const dragFactor = Math.exp(-s.drag * dt);
        s.vx *= dragFactor;
        s.vy *= dragFactor;
        s.vy += s.gravity * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;

        s.trail.push({ x: s.x, y: s.y });
        if (s.trail.length > 7) s.trail.shift();

        const norm = s.life / s.maxLife;
        const fade = (1 - norm) * (1 - norm * 0.45);
        const shimmer = s.glitter
          ? 0.68 + 0.32 * Math.sin(elapsed * 18 + s.glitterPhase)
          : 1;
        const alpha = Math.max(0, fade * shimmer);

        // Tapering glowing tail
        if (s.trail.length > 1) {
          for (let t = 1; t < s.trail.length; t++) {
            const p0 = s.trail[t - 1];
            const p1 = s.trail[t];
            const frac = t / s.trail.length;
            ctx.globalAlpha = alpha * frac * 0.62;
            ctx.strokeStyle = s.color;
            ctx.lineWidth = Math.max(0.6, s.size * frac * 0.95);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
        }

        // Bright ember head
        ctx.globalAlpha = alpha;
        ctx.fillStyle = norm < 0.25 ? '#FFFFFF' : s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * (1 - norm * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      launchSalvoRef.current = null;
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [active, intensity, accentColor]);

  useEffect(() => {
    if (volleySignal > 0 && volleySignal !== lastVolleyRef.current) {
      lastVolleyRef.current = volleySignal;
      launchSalvoRef.current?.(3);
    }
  }, [volleySignal]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-glass-skip=""
      className="fixed inset-0 z-[14] pointer-events-none"
    />
  );
}
