import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  swayAmp: number;
  swaySpeed: number;
  phase: number;
  twinklePhase: number;
  twinkleSpeed: number;
  baseAlpha: number;
  color: string;
  isStar: boolean;
  rotation: number;
  rotationSpeed: number;
}

const PALETTE = [
  '255, 244, 214', // warm buttercream
  '255, 196, 214', // soft blush rose
  '216, 184, 255', // Borahae pastel lavender
  '255, 224, 158', // storybook pale gold
  '255, 250, 245', // soft ivory
];

interface StorybookParticlesProps {
  mode?: 'normal' | 'final-hour' | 'grand-hour';
}

export function StorybookParticles({ mode = 'normal' }: StorybookParticlesProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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

    const baseCount = Math.min(42, Math.max(22, Math.floor((width * height) / 36000)));
    const count =
      mode === 'grand-hour'
        ? Math.min(68, Math.round(baseCount * 1.55))
        : mode === 'final-hour'
          ? Math.min(56, Math.round(baseCount * 1.3))
          : baseCount;

    const alphaBoost = mode === 'normal' ? 0 : mode === 'final-hour' ? 0.1 : 0.16;

    const particles: Particle[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 1.4 + Math.random() * (mode === 'normal' ? 2.4 : 2.9),
      vx: (Math.random() - 0.5) * 0.14,
      vy: -(0.16 + Math.random() * (mode === 'normal' ? 0.32 : 0.44)),
      swayAmp: 0.25 + Math.random() * 0.55,
      swaySpeed: 0.008 + Math.random() * 0.014,
      phase: Math.random() * Math.PI * 2,
      twinklePhase: Math.random() * Math.PI * 2,
      twinkleSpeed: 0.015 + Math.random() * 0.025,
      baseAlpha: Math.min(0.85, 0.24 + Math.random() * 0.42 + alphaBoost),
      color: PALETTE[i % PALETTE.length],
      isStar: mode === 'normal' ? i % 4 === 0 : i % 3 === 0,
      rotation: Math.random() * Math.PI,
      rotationSpeed: (Math.random() - 0.5) * 0.012,
    }));

    let rafId = 0;
    let tick = 0;

    const drawFourPointStar = (
      x: number,
      y: number,
      r: number,
      rotation: number,
      alpha: number,
      color: string
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rotation);
      ctx.fillStyle = `rgba(${color}, ${alpha})`;
      ctx.beginPath();
      const outer = r * 2.1;
      const inner = r * 0.48;
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2;
        const nextHalf = angle + Math.PI / 4;
        if (i === 0) {
          ctx.moveTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
        } else {
          ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
        }
        ctx.lineTo(Math.cos(nextHalf) * inner, Math.sin(nextHalf) * inner);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const renderFrame = () => {
      ctx.clearRect(0, 0, width, height);
      tick += 1;

      for (const p of particles) {
        if (!reducedMotion) {
          p.x += p.vx + Math.sin(tick * p.swaySpeed + p.phase) * p.swayAmp * 0.35;
          p.y += p.vy;
          p.twinklePhase += p.twinkleSpeed;
          p.rotation += p.rotationSpeed;

          if (p.y < -16) {
            p.y = height + 16;
            p.x = Math.random() * width;
          }
          if (p.x < -16) p.x = width + 16;
          if (p.x > width + 16) p.x = -16;
        }

        const twinkle = 0.55 + 0.45 * Math.sin(p.twinklePhase);
        const alpha = p.baseAlpha * twinkle;

        if (p.isStar) {
          drawFourPointStar(p.x, p.y, p.radius, p.rotation, alpha, p.color);
        } else {
          const grad = ctx.createRadialGradient(
            p.x,
            p.y,
            0,
            p.x,
            p.y,
            p.radius * 2.4
          );
          grad.addColorStop(0, `rgba(${p.color}, ${alpha})`);
          grad.addColorStop(0.55, `rgba(${p.color}, ${alpha * 0.45})`);
          grad.addColorStop(1, `rgba(${p.color}, 0)`);

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [mode]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-10 pointer-events-none"
    />
  );
}
