import { useEffect, useRef } from 'react';

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rotation: number;
  vRot: number;
  tilt: number;
  vTilt: number;
  isStar: boolean;
}

const CONFETTI_COLORS = [
  '#EF4444', // crimson red
  '#FBBF24', // victory gold
  '#F8FAFC', // crisp white
  '#34D399', // emerald accent
  '#FB7185', // celebration rose
  '#FCA5A5', // soft coral red
];

export function BirthdayConfetti() {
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

    const createBurstPiece = (originX: number, originY: number, dirBias: number): ConfettiPiece => {
      const speed = 5 + Math.random() * 8;
      const angle = -Math.PI / 2 + dirBias + (Math.random() - 0.5) * 0.9;
      return {
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        w: 6 + Math.random() * 6,
        h: 4 + Math.random() * 5,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.14,
        tilt: Math.random() * Math.PI * 2,
        vTilt: 0.05 + Math.random() * 0.08,
        isStar: Math.random() < 0.22,
      };
    };

    const pieces: ConfettiPiece[] = [];
    // Initial celebratory twin-side + center cannon burst
    for (let i = 0; i < 42; i++) {
      pieces.push(createBurstPiece(width * 0.18, height * 0.82, 0.35));
      pieces.push(createBurstPiece(width * 0.82, height * 0.82, -0.35));
    }
    for (let i = 0; i < 36; i++) {
      pieces.push(createBurstPiece(width * 0.5, height * 0.85, 0));
    }

    let rafId = 0;

    const drawStar = (x: number, y: number, r: number, rot: number, color: string) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const b = a + Math.PI / 4;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.lineTo(Math.cos(b) * r * 0.42, Math.sin(b) * r * 0.42);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];

        if (!reducedMotion) {
          p.vy += 0.11; // gentle gravity
          p.vx *= 0.992; // air drag
          p.vy *= 0.992;
          p.x += p.vx + Math.sin(p.tilt) * 0.45;
          p.y += p.vy;
          p.rotation += p.vRot;
          p.tilt += p.vTilt;

          // Recycle gently from top after falling off bottom for continuous celebration
          if (p.y > height + 24) {
            p.x = Math.random() * width;
            p.y = -18;
            p.vx = (Math.random() - 0.5) * 1.2;
            p.vy = 1.2 + Math.random() * 1.8;
          }
        }

        if (p.isStar) {
          drawStar(p.x, p.y, p.w * 0.72, p.rotation, p.color);
        } else {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.scale(1, Math.cos(p.tilt));
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-[15] pointer-events-none"
    />
  );
}
