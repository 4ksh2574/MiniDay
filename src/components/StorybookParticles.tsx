import { memo, useEffect, useRef } from 'react';
import {
  getSoftAccentHex,
  hexToRgb,
  mixHex,
  normalizeHexColor,
} from '../config/celebrationConfig';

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

const toRgbCsv = (hex: string) => {
  const { r, g, b } = hexToRgb(hex);
  return `${r}, ${g}, ${b}`;
};

interface StorybookParticlesProps {
  mode?: 'normal' | 'final-hour' | 'grand-hour';
  accentColor?: string;
}

export const StorybookParticles = memo(function StorybookParticles({
  mode = 'normal',
  accentColor = '#EF4444',
}: StorybookParticlesProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cleanAccent = normalizeHexColor(accentColor, '#EF4444');
    const softAccent = getSoftAccentHex(cleanAccent);
    const warmAccent = mixHex(cleanAccent, '#F472B6', 0.35);
    const palette = [
      toRgbCsv(mixHex(cleanAccent, '#FFFFFF', 0.25)),
      '251, 191, 36',
      toRgbCsv(warmAccent),
      toRgbCsv(softAccent),
      '248, 250, 252',
    ];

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
      color: palette[i % palette.length],
      isStar: mode === 'normal' ? i % 4 === 0 : i % 3 === 0,
      rotation: Math.random() * Math.PI,
      rotationSpeed: (Math.random() - 0.5) * 0.012,
    }));

    // Pre-render one soft radial sprite per palette color to avoid per-frame gradient allocations
    const spriteSize = 32;
    const halfSprite = spriteSize / 2;
    const glowSprites = palette.map((color) => {
      const off = document.createElement('canvas');
      off.width = spriteSize;
      off.height = spriteSize;
      const octx = off.getContext('2d');
      if (octx) {
        const grad = octx.createRadialGradient(
          halfSprite,
          halfSprite,
          0,
          halfSprite,
          halfSprite,
          halfSprite
        );
        grad.addColorStop(0, `rgba(${color}, 1)`);
        grad.addColorStop(0.55, `rgba(${color}, 0.45)`);
        grad.addColorStop(1, `rgba(${color}, 0)`);
        octx.fillStyle = grad;
        octx.fillRect(0, 0, spriteSize, spriteSize);
      }
      return off;
    });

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
      const outer = r * 2.1;
      const inner = r * 0.48;
      ctx.fillStyle = `rgba(${color}, ${alpha})`;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const angle = rotation + (i * Math.PI) / 2;
        const nextHalf = angle + Math.PI / 4;
        const ox = x + Math.cos(angle) * outer;
        const oy = y + Math.sin(angle) * outer;
        if (i === 0) {
          ctx.moveTo(ox, oy);
        } else {
          ctx.lineTo(ox, oy);
        }
        ctx.lineTo(x + Math.cos(nextHalf) * inner, y + Math.sin(nextHalf) * inner);
      }
      ctx.closePath();
      ctx.fill();
    };

    const renderFrame = () => {
      ctx.clearRect(0, 0, width, height);
      tick += 1;

      for (let idx = 0; idx < particles.length; idx++) {
        const p = particles[idx];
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
          const glowRadius = p.radius * 2.4;
          ctx.globalAlpha = alpha;
          ctx.drawImage(
            glowSprites[idx % glowSprites.length],
            p.x - glowRadius,
            p.y - glowRadius,
            glowRadius * 2,
            glowRadius * 2
          );
          ctx.globalAlpha = 1;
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
      data-glass-skip=""
      className="fixed inset-0 z-10 pointer-events-none"
    />
  );
});
