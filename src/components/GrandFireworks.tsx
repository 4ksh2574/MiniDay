import { useEffect, useRef } from 'react';

interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
  trail: { x: number; y: number }[];
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  alpha: number;
  decay: number;
  size: number;
  twinkle: boolean;
}

interface BurstFlash {
  x: number;
  y: number;
  radius: number;
  color: string;
  alpha: number;
}

interface GrandFireworksProps {
  active?: boolean;
  volleySignal?: number;
  intensity?: 'steady' | 'finale';
  onBurstSound?: () => void;
}

const FIREWORK_PALETTES = [
  ['#EF4444', '#FECACA', '#FFFFFF'], // Crimson Red
  ['#FBBF24', '#FEF08A', '#FB923C'], // Victory Gold
  ['#34D399', '#A7F3D0', '#FBBF24'], // Emerald & Gold
  ['#FB7185', '#FECDD3', '#FFFDF7'], // Celebration Rose
];

export function GrandFireworks({
  active = true,
  volleySignal = 0,
  intensity = 'steady',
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

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const spawnBurst = (bx: number, by: number, palette: string[]) => {
      const count = 42 + Math.floor(Math.random() * 20);
      const isRing = Math.random() < 0.35;

      flashesRef.current.push({
        x: bx,
        y: by,
        radius: 56 + Math.random() * 34,
        color: palette[0],
        alpha: 0.42,
      });

      for (let i = 0; i < count; i++) {
        const angle = isRing
          ? (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.08
          : Math.random() * Math.PI * 2;
        const speed = isRing
          ? 2.8 + Math.random() * 1.1
          : 1.3 + Math.random() * 4.1;
        const color = palette[i % palette.length];
        sparksRef.current.push({
          x: bx,
          y: by,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color,
          alpha: 1,
          decay: 0.011 + Math.random() * 0.011,
          size: 1.6 + Math.random() * 2.1,
          twinkle: Math.random() < 0.45,
        });
      }

      // Inner starlight ring
      if (isRing) {
        const innerColor = palette[1];
        for (let i = 0; i < 16; i++) {
          const angle = (i / 16) * Math.PI * 2;
          sparksRef.current.push({
            x: bx,
            y: by,
            vx: Math.cos(angle) * 1.45,
            vy: Math.sin(angle) * 1.45,
            color: innerColor,
            alpha: 1,
            decay: 0.015,
            size: 1.8,
            twinkle: true,
          });
        }
      }

      soundRef.current?.();
    };

    const spawnRocket = (xRatio?: number) => {
      if (reducedMotion) return;
      const palette =
        FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];
      const ratio = xRatio ?? 0.14 + Math.random() * 0.72;
      const startX = width * ratio;
      const startY = height + 8;
      const targetY = height * (0.14 + Math.random() * 0.3);
      const distance = Math.max(120, startY - targetY);
      const speed = Math.sqrt(2 * 0.12 * distance) * (0.95 + Math.random() * 0.1);

      rocketsRef.current.push({
        x: startX,
        y: startY,
        vx: (Math.random() - 0.5) * 1.2,
        vy: -speed,
        targetY,
        color: palette[0],
        trail: [],
      });
    };

    launchSalvoRef.current = (count: number) => {
      if (reducedMotion) return;
      const spreads = [0.22, 0.5, 0.78];
      for (let i = 0; i < count; i++) {
        spawnRocket(spreads[i % spreads.length] + (Math.random() - 0.5) * 0.08);
      }
    };

    // Launch welcoming opening volley if active
    if (active && !reducedMotion) {
      launchSalvoRef.current(intensity === 'finale' ? 3 : 2);
    }

    let rafId = 0;
    let frame = 0;
    const autoInterval = intensity === 'finale' ? 52 : 76;

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      frame += 1;

      if (reducedMotion) {
        if (active) {
          const centers = [
            { x: width * 0.22, y: height * 0.26, c: '#C49BFF' },
            { x: width * 0.78, y: height * 0.24, c: '#FFE08A' },
            { x: width * 0.5, y: height * 0.18, c: '#FF9BB0' },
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

      if (active && frame % autoInterval === 0 && rocketsRef.current.length < 6) {
        spawnRocket();
      }

      for (let i = flashesRef.current.length - 1; i >= 0; i--) {
        const f = flashesRef.current[i];
        f.alpha -= 0.024;
        if (f.alpha <= 0) {
          flashesRef.current.splice(i, 1);
          continue;
        }
        const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius);
        grad.addColorStop(0, `${f.color}${Math.round(f.alpha * 255)
          .toString(16)
          .padStart(2, '0')}`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = rocketsRef.current.length - 1; i >= 0; i--) {
        const r = rocketsRef.current[i];
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 8) r.trail.shift();

        r.x += r.vx;
        r.y += r.vy;
        r.vy += 0.12;

        for (let t = 0; t < r.trail.length; t++) {
          const pt = r.trail[t];
          ctx.globalAlpha = ((t + 1) / r.trail.length) * 0.65;
          ctx.fillStyle = r.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        ctx.fillStyle = '#FFFDF5';
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.5, 0, Math.PI * 2);
        ctx.fill();

        if (r.vy >= -0.6 || r.y <= r.targetY) {
          const palette =
            FIREWORK_PALETTES.find((p) => p[0] === r.color) ?? FIREWORK_PALETTES[0];
          spawnBurst(r.x, r.y, palette);
          rocketsRef.current.splice(i, 1);
        }
      }

      for (let i = sparksRef.current.length - 1; i >= 0; i--) {
        const s = sparksRef.current[i];
        s.vx *= 0.968;
        s.vy *= 0.968;
        s.vy += 0.045;
        s.x += s.vx;
        s.y += s.vy;
        s.alpha -= s.decay;

        if (s.alpha <= 0.02) {
          sparksRef.current.splice(i, 1);
          continue;
        }

        const flicker = s.twinkle && frame % 4 < 2 ? 0.55 : 1;
        ctx.globalAlpha = Math.max(0, s.alpha * flicker);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      rafId = window.requestAnimationFrame(render);
    };

    render();

    return () => {
      launchSalvoRef.current = null;
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [active, intensity]);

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
