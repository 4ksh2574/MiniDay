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
  depth: number; // 0.35 (distant bokeh) .. 1.0 (near sparkle)
  radius: number;
  vx: number;
  vy: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  twinklePhase: number;
  twinkleFreq: number;
  baseAlpha: number;
  colorIndex: number;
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
    const warmAccent = mixHex(cleanAccent, '#F472B6', 0.32);
    const palette = [
      toRgbCsv(mixHex(cleanAccent, '#FFFFFF', 0.25)),
      '251, 191, 36',
      toRgbCsv(warmAccent),
      toRgbCsv(softAccent),
      '248, 250, 252',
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

    const baseCount = Math.min(46, Math.max(24, Math.floor((width * height) / 34000)));
    const count =
      mode === 'grand-hour'
        ? Math.min(72, Math.round(baseCount * 1.5))
        : mode === 'final-hour'
          ? Math.min(58, Math.round(baseCount * 1.28))
          : baseCount;

    const alphaBoost = mode === 'normal' ? 0 : mode === 'final-hour' ? 0.08 : 0.14;

    // 3-layer parallax depth distribution for natural floating atmosphere
    const particles: Particle[] = Array.from({ length: count }, (_, i) => {
      const depth = 0.35 + Math.random() * 0.65;
      const speedMul = 0.55 + depth * 0.75;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        depth,
        radius: (1.2 + Math.random() * (mode === 'normal' ? 2.2 : 2.7)) * (0.65 + depth * 0.55),
        vx: (Math.random() - 0.5) * 9 * speedMul, // px/sec
        vy: -(9 + Math.random() * (mode === 'normal' ? 18 : 26)) * speedMul,
        swayAmp: (10 + Math.random() * 18) * speedMul,
        swayFreq: 0.35 + Math.random() * 0.45, // rad/sec
        phase: Math.random() * Math.PI * 2,
        twinklePhase: Math.random() * Math.PI * 2,
        twinkleFreq: 0.7 + Math.random() * 1.35, // rad/sec
        baseAlpha: Math.min(0.86, (0.22 + Math.random() * 0.38 + alphaBoost) * (0.55 + depth * 0.5)),
        colorIndex: i % palette.length,
        isStar: depth > 0.68 && (mode === 'normal' ? i % 4 === 0 : i % 3 === 0),
        rotation: Math.random() * Math.PI,
        rotationSpeed: (Math.random() - 0.5) * 0.55,
      };
    });

    // Pre-render soft optical bokeh glow sprites once per color
    const spriteSize = 40;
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
          halfSprite,
        );
        grad.addColorStop(0, `rgba(${color}, 1)`);
        grad.addColorStop(0.28, `rgba(${color}, 0.68)`);
        grad.addColorStop(0.62, `rgba(${color}, 0.18)`);
        grad.addColorStop(1, `rgba(${color}, 0)`);
        octx.fillStyle = grad;
        octx.fillRect(0, 0, spriteSize, spriteSize);
      }
      return off;
    });

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const drawFourPointStar = (
      x: number,
      y: number,
      r: number,
      rotation: number,
      alpha: number,
      color: string,
      colorIndex: number,
    ) => {
      // Soft halo beneath glint
      const haloR = r * 3.1;
      ctx.globalAlpha = alpha * 0.45;
      ctx.drawImage(glowSprites[colorIndex], x - haloR, y - haloR, haloR * 2, haloR * 2);
      ctx.globalAlpha = 1;

      const outer = r * 2.25;
      const inner = r * 0.36;
      ctx.fillStyle = `rgba(${color}, ${alpha})`;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const angle = rotation + (i * Math.PI) / 2;
        const nextHalf = angle + Math.PI / 4;
        const ox = x + Math.cos(angle) * outer;
        const oy = y + Math.sin(angle) * outer;
        if (i === 0) ctx.moveTo(ox, oy);
        else ctx.lineTo(ox, oy);
        ctx.lineTo(x + Math.cos(nextHalf) * inner, y + Math.sin(nextHalf) * inner);
      }
      ctx.closePath();
      ctx.fill();
    };

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      for (let idx = 0; idx < particles.length; idx++) {
        const p = particles[idx];
        if (!reducedMotion) {
          // Organic dual-harmonic breeze drift (dt-normalized)
          const breeze =
            Math.sin(elapsed * p.swayFreq + p.phase) * p.swayAmp +
            Math.cos(elapsed * p.swayFreq * 0.52 + p.phase * 1.4) * (p.swayAmp * 0.4);
          p.x += (p.vx + breeze) * dt;
          p.y += p.vy * dt;
          p.twinklePhase += p.twinkleFreq * dt;
          p.rotation += p.rotationSpeed * dt;

          if (p.y < -20) {
            p.y = height + 20;
            p.x = Math.random() * width;
          }
          if (p.x < -20) p.x = width + 20;
          if (p.x > width + 20) p.x = -20;
        }

        // Smooth natural breathing twinkle curve
        const wave = 0.5 + 0.5 * Math.sin(p.twinklePhase);
        const twinkle = 0.42 + 0.58 * (wave * wave);
        const alpha = p.baseAlpha * twinkle;

        if (p.isStar) {
          drawFourPointStar(
            p.x,
            p.y,
            p.radius,
            p.rotation,
            alpha,
            palette[p.colorIndex],
            p.colorIndex,
          );
        } else {
          const glowRadius = p.radius * (2.6 + (1 - p.depth) * 1.8);
          ctx.globalAlpha = alpha;
          ctx.drawImage(
            glowSprites[p.colorIndex],
            p.x - glowRadius,
            p.y - glowRadius,
            glowRadius * 2,
            glowRadius * 2,
          );
          ctx.globalAlpha = 1;
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [mode, accentColor]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-glass-skip=""
      className="fixed inset-0 z-10 pointer-events-none"
    />
  );
});
