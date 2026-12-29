import { memo, useEffect, useRef } from 'react';
import {
  getSoftAccentHex,
  mixHex,
  normalizeHexColor,
} from '../config/celebrationConfig';

type PieceShape = 'ribbon' | 'rect' | 'petal' | 'spark';

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  shadeColor: string;
  sheenColor: string;
  rotation: number;
  vRot: number;
  tilt: number;
  vTilt: number;
  swayPhase: number;
  swayFreq: number;
  drag: number;
  terminalVy: number;
  shape: PieceShape;
  isFoil: boolean;
}

interface BirthdayConfettiProps {
  accentColor?: string;
}

export const BirthdayConfetti = memo(function BirthdayConfetti({
  accentColor = '#EF4444',
}: BirthdayConfettiProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const accent = normalizeHexColor(accentColor, '#EF4444');
    const softAccent = getSoftAccentHex(accent);
    const palette = [
      accent,
      '#F5B942', // warm champagne gold
      '#FAF5EC', // crisp ivory paper
      '#34D399', // festive emerald
      mixHex(accent, '#FB7185', 0.45),
      softAccent,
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

    const pickShape = (r: number): PieceShape => {
      if (r < 0.42) return 'rect';
      if (r < 0.7) return 'ribbon';
      if (r < 0.88) return 'petal';
      return 'spark';
    };

    const createBurstPiece = (originX: number, originY: number, dirBias: number): ConfettiPiece => {
      const speed = 340 + Math.random() * 440; // px/sec
      const angle = -Math.PI / 2 + dirBias + (Math.random() - 0.5) * 0.88;
      const baseColor = palette[Math.floor(Math.random() * palette.length)];
      const shape = pickShape(Math.random());
      const isFoil = baseColor === '#F5B942' || Math.random() < 0.34;
      const w = shape === 'ribbon' ? 4 + Math.random() * 3 : 7 + Math.random() * 6;
      const h = shape === 'ribbon' ? 12 + Math.random() * 8 : 5 + Math.random() * 4;
      return {
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        w,
        h,
        color: baseColor,
        shadeColor: mixHex(baseColor, '#1A1110', 0.32),
        sheenColor: mixHex(baseColor, '#FFFFFF', 0.52),
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 7.5, // rad/sec
        tilt: Math.random() * Math.PI * 2,
        vTilt: 3.2 + Math.random() * 5.2,
        swayPhase: Math.random() * Math.PI * 2,
        swayFreq: 1.6 + Math.random() * 1.4,
        drag: 1.85 + Math.random() * 1.25, // exponential air resistance
        terminalVy: 62 + Math.random() * 78, // natural paper flutter speed
        shape,
        isFoil,
      };
    };

    const pieces: ConfettiPiece[] = [];
    // Layered twin-cannon + center celebratory burst
    for (let i = 0; i < 20; i++) {
      pieces.push(createBurstPiece(width * 0.14, height * 0.86, 0.38));
      pieces.push(createBurstPiece(width * 0.86, height * 0.86, -0.38));
    }
    for (let i = 0; i < 18; i++) {
      pieces.push(createBurstPiece(width * 0.5, height * 0.88, 0));
    }

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const drawStar = (r: number) => {
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const b = a + Math.PI / 4;
        const ox = Math.cos(a) * r;
        const oy = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(ox, oy);
        else ctx.lineTo(ox, oy);
        ctx.lineTo(Math.cos(b) * r * 0.38, Math.sin(b) * r * 0.38);
      }
      ctx.closePath();
      ctx.fill();
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];

        if (!reducedMotion) {
          // Real exponential air drag + gravity easing toward paper terminal velocity
          const airFactor = Math.exp(-p.drag * dt);
          p.vx *= airFactor;
          p.vy = p.terminalVy + (p.vy - p.terminalVy) * Math.exp(-(p.drag * 0.65) * dt);
          if (p.vy < 0) p.vy += 290 * dt;

          const flutterX = Math.sin(elapsed * p.swayFreq + p.swayPhase) * 42;
          p.x += (p.vx + flutterX) * dt;
          p.y += p.vy * dt;
          p.rotation += p.vRot * dt * (p.vy > 20 ? 0.62 : 1);
          p.tilt += p.vTilt * dt;

          // Gently re-enter from top after falling off-screen
          if (p.y > height + 28) {
            p.x = Math.random() * width;
            p.y = -20 - Math.random() * 40;
            p.vx = (Math.random() - 0.5) * 48;
            p.vy = p.terminalVy * (0.65 + Math.random() * 0.45);
          }
          if (p.x < -30) p.x = width + 30;
          if (p.x > width + 30) p.x = -30;
        }

        // Simulated 3D paper tumble shading (bright glint on foil, shadowed underside)
        const cosTilt = Math.cos(p.tilt);
        const absTilt = Math.abs(cosTilt);
        const faceColor =
          cosTilt < 0
            ? p.shadeColor
            : p.isFoil && absTilt > 0.78
              ? p.sheenColor
              : p.color;

        const cosR = Math.cos(p.rotation);
        const sinR = Math.sin(p.rotation);
        const scaleY = Math.max(0.14, absTilt) * (cosTilt < 0 ? -1 : 1);

        ctx.setTransform(
          cosR * dpr,
          sinR * dpr,
          -sinR * scaleY * dpr,
          cosR * scaleY * dpr,
          p.x * dpr,
          p.y * dpr,
        );
        ctx.fillStyle = faceColor;

        if (p.shape === 'spark') {
          drawStar(p.w * 0.68);
        } else if (p.shape === 'petal') {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.w * 0.52, p.h * 0.42, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'ribbon') {
          ctx.beginPath();
          ctx.roundRect(-p.w / 2, -p.h / 2, p.w, p.h, 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [accentColor]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-glass-skip=""
      className="fixed inset-0 z-[15] pointer-events-none"
    />
  );
});
