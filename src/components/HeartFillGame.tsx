import { PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { clockAudio } from '../audio/clockAudio';
import {
  getSoftAccentHex,
  hexToRgba,
  mixHex,
  normalizeHexColor,
  type CelebrationConfig,
} from '../config/celebrationConfig';
import {
  HOVER_X,
  HOVER_Y,
  PRESS,
  lerp,
  saturate,
  stepSpring,
  type LensState,
  type Spring,
} from './liquid-glass/controls/glass/physics';
import { useGlassCanvas } from './liquid-glass/controls/glass/useGlassCanvas';
import { useElementSize } from './liquid-glass/controls/shared';

interface HeartFillGameProps {
  config: CelebrationConfig;
  soundEnabled: boolean;
  onUnlockAudio: () => Promise<boolean>;
  onComplete: () => void;
}

interface TapPop {
  id: number;
  x: number;
  y: number;
  isPurple: boolean;
}

interface Ripple {
  id: number;
}

interface Bubble {
  x: number; // normalized 0..1 across heart width
  y: number; // 0..1 in heart 200x200 space (normalized)
  r: number;
  speed: number;
  phase: number;
}

const TARGET_CLICKS = 50;
const DESIGN_SIZE = 256;
const MARGIN = 44;

const HEART_SVG_D =
  'M100 176 C100 176 20 124 20 66 C20 38 42 20 66 20 C82 20 94 29 100 40 C106 29 118 20 134 20 C158 20 180 38 180 66 C180 124 100 176 100 176 Z';
const HIGHLIGHT_ARC_D = 'M44 58 C44 43 56 36 68 38';

let cachedHeartPath: Path2D | null = null;
let cachedHighlightPath: Path2D | null = null;

function getHeartPaths() {
  if (!cachedHeartPath && typeof Path2D !== 'undefined') {
    cachedHeartPath = new Path2D(HEART_SVG_D);
    cachedHighlightPath = new Path2D(HIGHLIGHT_ARC_D);
  }
  return { heart: cachedHeartPath, highlight: cachedHighlightPath };
}

function createInitialBubbles(): Bubble[] {
  return Array.from({ length: 14 }, (_, i) => ({
    x: 0.22 + ((i * 37) % 56) / 100,
    y: 0.35 + ((i * 53) % 55) / 100,
    r: 1.8 + (i % 3) * 1.1,
    speed: 0.16 + (i % 4) * 0.055,
    phase: i * 1.1,
  }));
}

export function HeartFillGame({
  config,
  soundEnabled,
  onUnlockAudio,
  onComplete,
}: HeartFillGameProps) {
  const [clicks, setClicks] = useState(0);
  const [pops, setPops] = useState<TapPop[]>([]);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const [completed, setCompleted] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);

  const [boxRef, boxSize] = useElementSize<HTMLButtonElement>();

  const palette = useMemo(() => {
    const accent = normalizeHexColor(config.accentColor, '#EF4444');
    const soft = getSoftAccentHex(accent);
    return {
      accent,
      soft,
      lightStop: mixHex(accent, '#FFFFFF', 0.65),
      midStop: mixHex(accent, '#FFFFFF', 0.18),
      deepStop: mixHex(accent, '#08090E', 0.44),
      backWave: hexToRgba(mixHex(accent, '#08090E', 0.3), 0.7),
      orbCenter: mixHex(accent, '#08090E', 0.68),
      orbMid: mixHex(accent, '#08090E', 0.8),
      orbEdge: mixHex(accent, '#08090E', 0.9),
      chamberBg: hexToRgba(mixHex(accent, '#08090E', 0.82), 0.56),
      rimColor: mixHex(accent, '#FFFFFF', 0.62),
      frostCenter: mixHex(accent, '#08090E', 0.74),
      frostEdge: mixHex(accent, '#08090E', 0.86),
    };
  }, [config.accentColor]);
  const paletteRef = useRef(palette);
  paletteRef.current = palette;

  const popIdRef = useRef(0);
  const completeTimerRef = useRef<number | null>(null);
  const popTimersRef = useRef<Set<number>>(new Set());

  const sim = useRef({
    targetFill: 0,
    fill: { x: 0, v: 0 } as Spring,
    slosh: { x: 0, v: 0 } as Spring,
    waveEnergy: { x: 0, v: 0 } as Spring,
    hx: { x: 0, v: 0 } as Spring,
    hy: { x: 0, v: 0 } as Spring,
    press: { x: 0, v: 0 } as Spring,
    hover: false,
    pressed: false,
    wavePhase: 0,
    clicks: 0,
    completed: false,
    bubbles: createInitialBubbles(),
  });

  useEffect(() => {
    sim.current.targetFill = clicks / TARGET_CLICKS;
    sim.current.clicks = clicks;
    sim.current.completed = completed;
  }, [clicks, completed]);

  useEffect(() => {
    let active = true;
    document.fonts?.ready.then(() => {
      if (active) setFontsReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const popTimers = popTimersRef.current;
    return () => {
      if (completeTimerRef.current) window.clearTimeout(completeTimerRef.current);
      popTimers.forEach((id) => window.clearTimeout(id));
      popTimers.clear();
    };
  }, []);

  const measuredSize = boxSize.width > 0 ? boxSize.width : DESIGN_SIZE;
  const unit = measuredSize / DESIGN_SIZE;

  const { canvasRef, invalidate } = useGlassCanvas({
    width: (DESIGN_SIZE + MARGIN * 2) * unit,
    height: (DESIGN_SIZE + MARGIN * 2) * unit,
    unit,
    cursorLight: true,
    step(dt, reduced) {
      const s = sim.current;
      if (reduced) {
        s.fill = { x: s.targetFill, v: 0 };
        s.slosh = { x: 0, v: 0 };
        s.waveEnergy = { x: 0, v: 0 };
        s.hx = { x: 0, v: 0 };
        s.hy = { x: 0, v: 0 };
        s.press = { x: s.pressed ? 1 : 0, v: 0 };
        return false;
      }

      const a = stepSpring(s.fill, s.targetFill, 12, 0.72, dt);
      const b = stepSpring(s.slosh, 0, 14, 0.24, dt);
      const c = stepSpring(s.waveEnergy, 0, 8, 0.65, dt);
      const hoverTarget = s.hover ? 1 : 0;
      const d = stepSpring(s.hx, hoverTarget, HOVER_X.omega, HOVER_X.zeta, dt);
      const e = stepSpring(s.hy, hoverTarget, HOVER_Y.omega, HOVER_Y.zeta, dt);
      const f = stepSpring(s.press, s.pressed ? 1 : 0, PRESS.omega, PRESS.zeta, dt);

      const liquidMoving = (!s.completed && s.fill.x > 0.005) || s.waveEnergy.x > 0.01;
      if (liquidMoving) {
        s.wavePhase += dt * (3.8 + s.waveEnergy.x * 2.5);
        for (const bbl of s.bubbles) {
          bbl.y -= bbl.speed * dt;
          if (bbl.y < 0.1) {
            bbl.y = 0.88;
          }
        }
      }

      return a || b || c || d || e || f || liquidMoving;
    },
    draw(bg): LensState {
      const s = sim.current;
      const p = paletteRef.current;
      const sizePx = measuredSize;
      const cx = (MARGIN + DESIGN_SIZE / 2) * unit;
      const cy = (MARGIN + DESIGN_SIZE / 2) * unit;
      const orbRadiusPx = sizePx * 0.48;
      const fillRatio = saturate(s.fill.x);

      // 1. Outer translucent Liquid Glass orb backdrop on `bg`
      bg.save();
      bg.beginPath();
      bg.arc(cx, cy, orbRadiusPx, 0, Math.PI * 2);
      bg.clip();

      const orbBg = bg.createRadialGradient(
        cx - orbRadiusPx * 0.22,
        cy - orbRadiusPx * 0.25,
        orbRadiusPx * 0.08,
        cx,
        cy,
        orbRadiusPx,
      );
      orbBg.addColorStop(0, hexToRgba(p.orbCenter, 0.42 + fillRatio * 0.28));
      orbBg.addColorStop(0.68, hexToRgba(p.orbMid, 0.58 + fillRatio * 0.22));
      orbBg.addColorStop(1, hexToRgba(p.orbEdge, 0.78));
      bg.fillStyle = orbBg;
      bg.fillRect(cx - orbRadiusPx, cy - orbRadiusPx, orbRadiusPx * 2, orbRadiusPx * 2);

      // Subtle inner rim tint that refracts chromatically at the curved orb edge
      bg.beginPath();
      bg.arc(cx, cy, orbRadiusPx - 2 * unit, 0, Math.PI * 2);
      bg.strokeStyle = hexToRgba(p.rimColor, 0.26 + fillRatio * 0.28);
      bg.lineWidth = 3 * unit;
      bg.stroke();

      // 2. Heart vessel inside the liquid glass orb (scaled from 200x200 SVG coordinates)
      const { heart, highlight } = getHeartPaths();
      const heartScale = (sizePx * 0.8) / 200;
      const hx0 = cx - 100 * heartScale;
      const hy0 = cy - 98 * heartScale;

      if (heart) {
        bg.save();
        bg.translate(hx0, hy0);
        bg.scale(heartScale, heartScale);

        // Dark translucent heart chamber
        bg.fillStyle = p.chamberBg;
        bg.fill(heart);

        // Clip liquid waves & bubbles inside the heart silhouette
        bg.save();
        bg.clip(heart);

        if (fillRatio > 0.002) {
          const baseWaveY = 178 - fillRatio * 162;
          const amp = 4.2 + s.waveEnergy.x * 5.2;
          const tilt = s.slosh.x * 16;

          // Back deeper liquid crest
          bg.beginPath();
          bg.moveTo(-10, 210);
          for (let x = 0; x <= 210; x += 6) {
            const normX = (x - 100) / 100;
            const y =
              baseWaveY +
              normX * tilt * 0.65 +
              Math.sin(x * 0.065 - s.wavePhase * 0.9 + 1.2) * (amp * 0.78);
            bg.lineTo(x, y);
          }
          bg.lineTo(210, 210);
          bg.closePath();
          bg.fillStyle = p.backWave;
          bg.fill();

          // Front vibrant liquid body
          bg.beginPath();
          bg.moveTo(-10, 210);
          for (let x = 0; x <= 210; x += 5) {
            const normX = (x - 100) / 100;
            const y =
              baseWaveY +
              normX * tilt +
              Math.sin(x * 0.055 + s.wavePhase) * amp +
              Math.cos(x * 0.11 - s.wavePhase * 1.4) * (amp * 0.35);
            bg.lineTo(x, y);
          }
          bg.lineTo(210, 210);
          bg.closePath();

          const liqGrad = bg.createLinearGradient(0, baseWaveY - 12, 0, 180);
          liqGrad.addColorStop(0, p.lightStop);
          liqGrad.addColorStop(0.28, p.midStop);
          liqGrad.addColorStop(0.75, p.accent);
          liqGrad.addColorStop(1, p.deepStop);
          bg.fillStyle = liqGrad;
          bg.fill();

          // Glowing liquid meniscus crest highlight
          bg.beginPath();
          for (let x = 0; x <= 210; x += 5) {
            const normX = (x - 100) / 100;
            const y =
              baseWaveY +
              normX * tilt +
              Math.sin(x * 0.055 + s.wavePhase) * amp +
              Math.cos(x * 0.11 - s.wavePhase * 1.4) * (amp * 0.35);
            if (x === 0) bg.moveTo(x, y);
            else bg.lineTo(x, y);
          }
          bg.strokeStyle = 'rgba(255, 245, 250, 0.82)';
          bg.lineWidth = 2.4;
          bg.stroke();

          // Rising glowing bubbles inside the liquid
          for (const bbl of s.bubbles) {
            const bx = 24 + bbl.x * 152 + Math.sin(s.wavePhase + bbl.phase) * 3;
            const by = baseWaveY + 10 + bbl.y * Math.max(8, 172 - baseWaveY);
            if (by > baseWaveY + 4 && by < 176) {
              bg.beginPath();
              bg.arc(bx, by, bbl.r, 0, Math.PI * 2);
              bg.fillStyle = 'rgba(255, 245, 250, 0.36)';
              bg.fill();
            }
          }
        }

        bg.restore();

        // Frosted-crystal rim around the heart silhouette
        bg.strokeStyle = mixHex(p.accent, '#FFFFFF', 0.72);
        bg.lineWidth = 4.6;
        bg.lineJoin = 'round';
        bg.stroke(heart);

        if (highlight) {
          bg.strokeStyle = 'rgba(255, 255, 255, 0.68)';
          bg.lineWidth = 3.8;
          bg.lineCap = 'round';
          bg.stroke(highlight);
        }

        bg.restore();
      }

      // 3. Crisp centered counter text inside the glass chamber
      bg.font = `700 ${32 * unit}px Fredoka, "Plus Jakarta Sans", system-ui, sans-serif`;
      bg.textAlign = 'center';
      bg.textBaseline = 'middle';
      bg.fillStyle = 'rgba(10, 8, 16, 0.72)';
      bg.fillText(`${s.clicks} / ${TARGET_CLICKS}`, cx, cy + 2.5 * unit);
      bg.fillStyle = '#FFFFFF';
      bg.fillText(`${s.clicks} / ${TARGET_CLICKS}`, cx, cy);

      if (s.completed) {
        bg.font = `600 ${13 * unit}px "Plus Jakarta Sans", system-ui, sans-serif`;
        bg.fillStyle = '#FFF4D6';
        bg.fillText('★ Full!', cx, cy + 26 * unit);
      }

      bg.restore();

      // 4. WebGL2 Liquid Glass refractive sphere lens
      const pressBoost = saturate(s.press.x);
      const tapBoost = saturate(s.waveEnergy.x * 0.45);
      const orbDesignR = DESIGN_SIZE * 0.48;
      const stretchX = 1 + s.hx.x * 0.045 + pressBoost * 0.075 + s.waveEnergy.x * 0.028;
      const stretchY = 1 + s.hy.x * 0.045 + pressBoost * 0.075 - s.waveEnergy.x * 0.022;

      return {
        x: MARGIN + DESIGN_SIZE / 2,
        y: MARGIN + DESIGN_SIZE / 2,
        hx: orbDesignR,
        hy: orbDesignR,
        radius: orbDesignR,
        bevel: 42,
        refract: lerp(26, 40, Math.max(saturate(s.hx.x), pressBoost, tapBoost)),
        mag: 0.065 + pressBoost * 0.055,
        disp: 0.22,
        blurCenter: 0.05,
        blurEdge: 2.1,
        frost: 0.02 * (1 - pressBoost),
        rim: lerp(0.68, 0.9, Math.max(saturate(s.hx.x), pressBoost)),
        caustic: 0.16,
        inner: 0.11,
        topRefl: 0.34,
        shadowOpacity: 0.18,
        shadowSoftness: 34,
        shadowOffset: 18,
        stretchX,
        stretchY,
        shiftX: 0,
        frostCenter: p.frostCenter,
        frostEdge: p.frostEdge,
      };
    },
  });

  useEffect(() => {
    invalidate();
  }, [clicks, completed, fontsReady, measuredSize, config.accentColor, invalidate]);

  const registerTap = useCallback(
    async (clientX?: number, clientY?: number, rect?: DOMRect) => {
      if (completed) return;

      if (soundEnabled) {
        await onUnlockAudio();
      }

      // Impulse liquid slosh & glass wobble on every tap
      const s = sim.current;
      const relX =
        clientX !== undefined && rect && rect.width > 0
          ? ((clientX - rect.left) / rect.width - 0.5) * 2
          : (Math.random() - 0.5) * 1.4;
      const sloshDir = Math.abs(relX) < 0.15 ? (popIdRef.current % 2 === 0 ? 1 : -1) : Math.sign(relX);
      s.slosh.v += sloshDir * 4.5;
      s.waveEnergy.v = Math.min(s.waveEnergy.v + 5.5, 9);
      s.hx.v += 1.6;
      s.hy.v -= 1.3;
      invalidate();

      setClicks((prev) => {
        if (prev >= TARGET_CLICKS) return prev;
        const next = prev + 1;

        if (soundEnabled) {
          if (next === TARGET_CLICKS) {
            clockAudio.playHeartComplete(0.85);
          } else {
            clockAudio.playHeartTap(next, TARGET_CLICKS, 0.8);
          }
        }

        if (next === TARGET_CLICKS) {
          setCompleted(true);
          completeTimerRef.current = window.setTimeout(() => {
            onComplete();
          }, 950);
        }

        return next;
      });

      const x =
        clientX !== undefined && rect
          ? clientX - rect.left
          : 120 + (Math.random() - 0.5) * 64;
      const y =
        clientY !== undefined && rect
          ? clientY - rect.top
          : 110 + (Math.random() - 0.5) * 44;

      const id = ++popIdRef.current;
      setPops((prev) => [
        ...prev.slice(-10),
        { id, x, y, isPurple: id % 2 === 0 },
      ]);
      setRipples((prev) => [...prev.slice(-4), { id }]);
      const cleanupId = window.setTimeout(() => {
        popTimersRef.current.delete(cleanupId);
        setPops((prev) => prev.filter((p) => p.id !== id));
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 650);
      popTimersRef.current.add(cleanupId);
    },
    [completed, soundEnabled, onUnlockAudio, onComplete, invalidate],
  );

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    sim.current.pressed = true;
    invalidate();
    const rect = e.currentTarget.getBoundingClientRect();
    void registerTap(e.clientX, e.clientY, rect);
  };

  const progress = clicks / TARGET_CLICKS;

  const statusText = completed
    ? `Heart Filled! ★ Overflowing with ${config.occasionName} cheer!`
    : clicks === 0
      ? 'Tap rapidly on the liquid heart 50 times to fill it up'
      : clicks < 18
        ? 'Keep tapping fast!'
        : clicks < 36
          ? 'Halfway full — keep the momentum going!'
          : 'Almost bursting — just a few more!';

  return (
    <section
      aria-label="Fill the Heart Minigame"
      className="relative z-20 w-full max-w-xl mx-auto px-5 flex flex-col items-center justify-center text-center animate-card-enter"
    >
      <div className="flex flex-col items-center gap-6">
        <div className="space-y-1.5">
          <p
            className="font-display text-xs sm:text-sm font-medium tracking-wide drop-shadow"
            style={{ color: palette.soft }}
          >
            {config.occasionName} · Step 1 of 2
          </p>
          <h1
            className="font-display font-bold text-white text-balance leading-tight drop-shadow-[0_3px_14px_rgba(0,0,0,0.65)]"
            style={{ fontSize: 'clamp(1.9rem, 4.4vw, 2.8rem)' }}
          >
            Fill the Heart
          </h1>
          <p className="text-sm sm:text-base text-white/90 drop-shadow">
            {statusText}
          </p>
        </div>

        {/* Liquid Glass Orb + Sloshing Heart Vessel */}
        <div className="relative flex items-center justify-center py-2">
          {/* Dynamic radial glow that intensifies as heart fills */}
          <div
            aria-hidden="true"
            className="absolute w-80 h-80 rounded-full pointer-events-none transition-all duration-200"
            style={{
              background: `radial-gradient(circle, ${hexToRgba(palette.midStop, 0.58)} 0%, ${hexToRgba(palette.accent, 0.18)} 45%, transparent 72%)`,
              opacity: 0.25 + progress * 0.5,
              transform: `scale(${0.85 + progress * 0.35})`,
            }}
          />

          {/* Expanding click ripples */}
          {ripples.map((r) => (
            <span
              key={r.id}
              aria-hidden="true"
              className="animate-ripple-out absolute w-56 h-56 sm:w-64 sm:h-64 rounded-full border-2 pointer-events-none"
              style={{ borderColor: hexToRgba(palette.soft, 0.65) }}
            />
          ))}

          <button
            ref={boxRef}
            type="button"
            onPointerEnter={() => {
              sim.current.hover = true;
              invalidate();
            }}
            onPointerLeave={() => {
              sim.current.hover = false;
              sim.current.pressed = false;
              invalidate();
            }}
            onPointerDown={handlePointerDown}
            onPointerUp={() => {
              sim.current.pressed = false;
              invalidate();
            }}
            onPointerCancel={() => {
              sim.current.pressed = false;
              invalidate();
            }}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                void registerTap();
              }
            }}
            aria-label={`Tap heart to fill (${clicks} of ${TARGET_CLICKS})`}
            className="relative w-60 h-60 sm:w-68 sm:h-68 flex items-center justify-center cursor-pointer select-none touch-manipulation outline-none [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white rounded-full"
          >
            {/* Fallback glass layer beneath WebGL2 canvas */}
            <div
              aria-hidden="true"
              className="absolute inset-2 z-0 rounded-full border border-white/15 flex flex-col items-center justify-center pointer-events-none"
              style={{ backgroundColor: hexToRgba(palette.orbMid, 0.8) }}
            >
              <span className="font-display font-bold text-3xl sm:text-4xl text-white tabular-nums">
                {clicks} / {TARGET_CLICKS}
              </span>
              {completed && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#FFF4D6] mt-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Full!</span>
                </span>
              )}
            </div>

            <canvas
              ref={canvasRef}
              aria-hidden="true"
              className="pointer-events-none absolute z-10"
              style={{
                left: -MARGIN * unit,
                top: -MARGIN * unit,
                width: (DESIGN_SIZE + MARGIN * 2) * unit,
                height: (DESIGN_SIZE + MARGIN * 2) * unit,
              }}
            />

            {pops.map((p) => (
              <span
                key={p.id}
                aria-hidden="true"
                className="animate-heart-pop absolute z-20 pointer-events-none font-display font-bold text-sm drop-shadow"
                style={{
                  left: `${p.x}px`,
                  top: `${p.y}px`,
                  color: p.isPurple ? palette.soft : '#FDE68A',
                }}
              >
                {p.isPurple ? '+1 ★' : '+1 ♥'}
              </span>
            ))}
          </button>
        </div>

        {/* Clean Fill Meter */}
        <div className="w-full max-w-xs">
          <div className="w-full h-2.5 rounded-full bg-white/20 overflow-hidden border border-white/20">
            <div
              className="h-full rounded-full transition-[width] duration-150 ease-out"
              style={{
                width: `${progress * 100}%`,
                backgroundImage: `linear-gradient(to right, ${palette.accent}, #FBBF24)`,
              }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
