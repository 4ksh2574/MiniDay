import { PointerEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { clockAudio } from '../audio/clockAudio';

interface HeartFillGameProps {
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

const TARGET_CLICKS = 50;

export function HeartFillGame({
  soundEnabled,
  onUnlockAudio,
  onComplete,
}: HeartFillGameProps) {
  const [clicks, setClicks] = useState(0);
  const [bouncing, setBouncing] = useState(false);
  const [pops, setPops] = useState<TapPop[]>([]);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const [completed, setCompleted] = useState(false);
  const popIdRef = useRef(0);
  const bounceTimerRef = useRef<number | null>(null);
  const completeTimerRef = useRef<number | null>(null);
  const popTimersRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const popTimers = popTimersRef.current;
    return () => {
      if (bounceTimerRef.current) window.clearTimeout(bounceTimerRef.current);
      if (completeTimerRef.current) window.clearTimeout(completeTimerRef.current);
      popTimers.forEach((id) => window.clearTimeout(id));
      popTimers.clear();
    };
  }, []);

  const registerTap = useCallback(
    async (clientX?: number, clientY?: number, rect?: DOMRect) => {
      if (completed) return;

      if (soundEnabled) {
        await onUnlockAudio();
      }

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

      setBouncing(true);
      if (bounceTimerRef.current) window.clearTimeout(bounceTimerRef.current);
      bounceTimerRef.current = window.setTimeout(() => setBouncing(false), 110);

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
    [completed, soundEnabled, onUnlockAudio, onComplete]
  );

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    void registerTap(e.clientX, e.clientY, rect);
  };

  const progress = clicks / TARGET_CLICKS;
  const fillTopY = 178 - progress * 160;

  const statusText = completed
    ? 'Mission Accomplished! ★ Overflowing with birthday cheer!'
    : clicks === 0
      ? 'Tap rapidly on the heart 50 times to fill it up'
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
          <p className="font-display text-xs sm:text-sm font-medium tracking-wide text-[#FECACA] drop-shadow">
            MissionJEET Celebration · Step 1 of 2
          </p>
          <h1
            className="font-display font-bold text-white text-balance leading-tight drop-shadow-[0_3px_14px_rgba(0,0,0,0.65)]"
            style={{ fontSize: 'clamp(1.9rem, 4.4vw, 2.8rem)' }}
          >
            Fill the Birthday Heart
          </h1>
          <p className="text-sm sm:text-base text-[#FEE2E2]/90 drop-shadow">
            {statusText}
          </p>
        </div>

        {/* Open Floating Heart Vessel with Radiating Ripples */}
        <div className="relative flex items-center justify-center py-2">
          {/* Dynamic radial glow that intensifies as heart fills */}
          <div
            aria-hidden="true"
            className="absolute w-64 h-64 rounded-full bg-[#FF7B9C] blur-3xl pointer-events-none transition-all duration-200"
            style={{
              opacity: 0.16 + progress * 0.34,
              transform: `scale(${0.85 + progress * 0.35})`,
            }}
          />

          {/* Expanding click ripples */}
          {ripples.map((r) => (
            <span
              key={r.id}
              aria-hidden="true"
              className="animate-ripple-out absolute w-52 h-52 sm:w-60 sm:h-60 rounded-full border-2 border-[#FFB6C8]/65 pointer-events-none"
            />
          ))}

          <button
            type="button"
            onPointerDown={handlePointerDown}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                void registerTap();
              }
            }}
            aria-label={`Tap heart to fill (${clicks} of ${TARGET_CLICKS})`}
            className="relative w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center cursor-pointer select-none touch-manipulation outline-none [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF9BB0] rounded-full"
            style={{
              transform: bouncing
                ? 'scale(1.11)'
                : completed
                  ? 'scale(1.07)'
                  : 'scale(1)',
              transition: 'transform 110ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <svg
              viewBox="0 0 200 200"
              className="w-full h-full drop-shadow-[0_16px_36px_rgba(240,93,126,0.45)]"
            >
              <defs>
                <clipPath id="heartVesselClip">
                  <path d="M100 176 C100 176 20 124 20 66 C20 38 42 20 66 20 C82 20 94 29 100 40 C106 29 118 20 134 20 C158 20 180 38 180 66 C180 124 100 176 100 176 Z" />
                </clipPath>
                <linearGradient id="heartLiquidGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FF9BB0" />
                  <stop offset="55%" stopColor="#F05D7E" />
                  <stop offset="100%" stopColor="#D63E62" />
                </linearGradient>
              </defs>

              <path
                d="M100 176 C100 176 20 124 20 66 C20 38 42 20 66 20 C82 20 94 29 100 40 C106 29 118 20 134 20 C158 20 180 38 180 66 C180 124 100 176 100 176 Z"
                fill="rgba(36, 18, 30, 0.45)"
              />

              <g clipPath="url(#heartVesselClip)">
                <g
                  style={{
                    transform: `translateY(${fillTopY}px)`,
                    transition: 'transform 140ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                >
                  <path
                    className="animate-heart-wave"
                    d="M-60 8 Q-45 0 -30 8 T0 8 T30 8 T60 8 T90 8 T120 8 T150 8 T180 8 T210 8 T240 8 T270 8 L270 220 L-60 220 Z"
                    fill="url(#heartLiquidGrad)"
                  />
                </g>
              </g>

              <path
                d="M100 176 C100 176 20 124 20 66 C20 38 42 20 66 20 C82 20 94 29 100 40 C106 29 118 20 134 20 C158 20 180 38 180 66 C180 124 100 176 100 176 Z"
                fill="none"
                stroke="#FFD6E2"
                strokeWidth="5"
                strokeLinejoin="round"
              />

              <path
                d="M44 58 C44 43 56 36 68 38"
                fill="none"
                stroke="rgba(255,255,255,0.55)"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="font-display font-bold text-3xl sm:text-4xl text-white drop-shadow-[0_2px_10px_rgba(60,12,28,0.75)] tabular-nums">
                {clicks} / {TARGET_CLICKS}
              </span>
              {completed && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#FFF4D6] mt-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Full!</span>
                </span>
              )}
            </div>

            {pops.map((p) => (
              <span
                key={p.id}
                aria-hidden="true"
                className={`animate-heart-pop absolute pointer-events-none font-display font-bold text-sm drop-shadow ${
                  p.isPurple ? 'text-[#FECACA]' : 'text-[#FDE68A]'
                }`}
                style={{ left: `${p.x}px`, top: `${p.y}px` }}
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
              className="h-full rounded-full bg-gradient-to-r from-[#EF4444] to-[#FBBF24] transition-[width] duration-150 ease-out"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
