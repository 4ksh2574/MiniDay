import { useCallback, useRef, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { SparklesIcon } from '@hugeicons/core-free-icons';
import { ArrowUp } from 'lucide-react';
import { GlassActionButton, GlassButton } from '@/components/liquid-glass';
import { clockAudio } from '../audio/clockAudio';
import {
  formatIstDisplay,
  getDeepAccentHex,
  getSoftAccentHex,
  hexToRgba,
  mixHex,
  normalizeHexColor,
  type CelebrationConfig,
} from '../config/celebrationConfig';
import { BirthdayConfetti } from './BirthdayConfetti';
import { GrandFireworks } from './GrandFireworks';

interface BirthdayStartedIntroProps {
  config: CelebrationConfig;
  isGrandHour: boolean;
  soundEnabled: boolean;
  onUnlockAudio: () => Promise<boolean>;
  onContinue: () => void;
}

const GRID_COLS = 13;
const GRID_ROWS = 7;

const fadeCell = (col: number, row: number) => {
  const distance = Math.hypot(
    (col - (GRID_COLS - 1) / 2) / (GRID_COLS / 2),
    (row - (GRID_ROWS - 1) / 2) / (GRID_ROWS / 2),
  );
  return Math.min(1, Math.max(0, (1 - distance) / 0.45));
};

export function BirthdayStartedIntro({
  config,
  isGrandHour,
  soundEnabled,
  onUnlockAudio,
  onContinue,
}: BirthdayStartedIntroProps) {
  const [volleySignal, setVolleySignal] = useState(0);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const formattedIst = formatIstDisplay(config.targetIsoIst);

  const accent = normalizeHexColor(config.accentColor, '#EF4444');
  const softAccent = getSoftAccentHex(accent);
  const deepAccent = getDeepAccentHex(accent);
  const celebrationWave: readonly string[] = [
    mixHex(accent, '#08090E', 0.42),
    accent,
    mixHex(accent, '#FB7185', 0.45),
    '#fde68a',
  ];

  const handleBurstSound = useCallback(() => {
    if (soundEnabledRef.current && clockAudio.isRunning()) {
      clockAudio.playFireworkBurst(0.65);
    }
  }, []);

  const handleActivateCelebration = useCallback(async () => {
    if (soundEnabledRef.current) {
      const ok = await onUnlockAudio();
      if (ok) {
        clockAudio.playMagicShopChime(0.85);
      }
    }
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, 650);
    });
  }, [onUnlockAudio]);

  const handleLaunchFireworks = async () => {
    setVolleySignal((v) => v + 1);
    if (soundEnabled) {
      const ok = await onUnlockAudio();
      if (ok) {
        clockAudio.playFireworkBurst(0.85);
      }
    }
  };

  return (
    <section
      aria-label={`${config.occasionName} Celebration Started`}
      className="relative z-20 h-dvh w-screen flex flex-col items-center justify-center px-6 text-center overflow-hidden"
    >
      {/* Grand Celebration Hour Fireworks Show */}
      {isGrandHour && (
        <GrandFireworks
          active
          intensity="finale"
          volleySignal={volleySignal}
          onBurstSound={handleBurstSound}
        />
      )}

      {/* Festive Burst Confetti on Transition */}
      <BirthdayConfetti />

      {/* Expanding Chime Halo Rings */}
      <div
        aria-hidden="true"
        className="relative flex items-center justify-center mb-5"
      >
        <span
          className="animate-ring-expand absolute w-32 h-32 rounded-full border-2"
          style={{ borderColor: hexToRgba(accent, 0.75) }}
        />
        <span
          className="animate-ring-expand absolute w-32 h-32 rounded-full border-2 border-[#FBBF24]/65"
          style={{ animationDelay: '0.65s' }}
        />
        {isGrandHour && (
          <span
            className="animate-ring-expand absolute w-40 h-40 rounded-full border-2"
            style={{
              animationDelay: '1.15s',
              borderColor: hexToRgba(softAccent, 0.6),
            }}
          />
        )}

        {/* Twinkling corner sparkles */}
        <span className="animate-twinkle absolute -top-3 -left-5 text-[#FBBF24] text-sm">
          ✦
        </span>
        <span
          className="animate-twinkle absolute -bottom-2 -right-5 text-sm"
          style={{ animationDelay: '0.8s', color: softAccent }}
        >
          ✦
        </span>

        {/* Animated Clock Striking Target Time */}
        <div
          className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full backdrop-blur-md border-2 flex items-center justify-center"
          style={{
            backgroundColor: hexToRgba(deepAccent, 0.88),
            borderColor: isGrandHour
              ? 'rgba(251, 191, 36, 0.85)'
              : hexToRgba(softAccent, 0.75),
            boxShadow: isGrandHour
              ? `0 0 55px rgba(251,191,36,0.42), 0 0 45px ${hexToRgba(accent, 0.52)}`
              : `0 0 45px ${hexToRgba(accent, 0.45)}`,
          }}
        >
          <svg viewBox="0 0 100 100" className="w-20 h-20 sm:w-24 sm:h-24">
            {Array.from({ length: 12 }, (_, i) => {
              const angle = (i * 30 * Math.PI) / 180;
              const x1 = 50 + Math.sin(angle) * 38;
              const y1 = 50 - Math.cos(angle) * 38;
              const x2 = 50 + Math.sin(angle) * 43;
              const y2 = 50 - Math.cos(angle) * 43;
              return (
                <line
                  key={i}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={i === 0 ? '#FBBF24' : hexToRgba(softAccent, 0.68)}
                  strokeWidth={i === 0 ? '3' : '1.8'}
                  strokeLinecap="round"
                />
              );
            })}

            {/* Hour hand */}
            <line
              x1="50"
              y1="50"
              x2="50"
              y2="27"
              stroke="#FBBF24"
              strokeWidth="3.5"
              strokeLinecap="round"
            />

            {/* Minute hand */}
            <line
              className="animate-clock-strike"
              x1="50"
              y1="50"
              x2="50"
              y2="16"
              stroke={accent}
              strokeWidth="2.8"
              strokeLinecap="round"
            />

            <circle cx="50" cy="50" r="4" fill="#F8FAFC" />
          </svg>
        </div>
      </div>

      {/* Festive Typography Reveal */}
      <div className="relative z-20 animate-intro-in space-y-2.5 max-w-xl">
        <p className="font-mono-tabular text-xs sm:text-sm font-semibold tracking-widest text-[#FBBF24] drop-shadow uppercase">
          {isGrandHour
            ? `GRAND CELEBRATION · ${formattedIst.grandWindowLabel}`
            : `${formattedIst.timeLabel} · ${formattedIst.dateLabel.toUpperCase()}`}
        </p>

        <h1
          className="font-display font-bold text-white text-balance leading-[1.12] drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)]"
          style={{ fontSize: 'clamp(2.1rem, 5vw, 3.5rem)' }}
        >
          {config.introHeadline}
        </h1>
      </div>

      {/* Liquid Glass Activation Stage with Centered Radial Fine Grid + Sweep Wave */}
      <div className="relative isolate flex flex-col items-center justify-center gap-5 py-8 w-full max-w-xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]"
        >
          {Array.from({ length: GRID_COLS * GRID_ROWS }, (_, i) => (
            <span
              key={i}
              className="relative size-10"
              style={{
                opacity: fadeCell(i % GRID_COLS, Math.floor(i / GRID_COLS)),
              }}
            >
              <span className="absolute inset-x-0 top-0 h-px bg-white/12" />
              <span className="absolute inset-y-0 left-0 w-px bg-white/12" />
            </span>
          ))}
        </div>

        <p
          className="text-sm sm:text-base max-w-md mx-auto leading-relaxed drop-shadow"
          style={{ color: hexToRgba(mixHex(accent, '#FFFFFF', 0.85), 0.92) }}
        >
          {isGrandHour
            ? 'Celebration fireworks are lit — activate the surprises!'
            : config.introSubtitle}
        </p>

        <GlassActionButton
          size="lg"
          material="tinted"
          className="bg-white text-neutral-950 transition-colors duration-300"
          pendingLabel="Activating"
          successLabel="Activated"
          onAction={handleActivateCelebration}
          icon={<ArrowUp className="w-4 h-4" strokeWidth={2.2} />}
          sweep={{
            from: 'center',
            colors: celebrationWave,
            change: onContinue,
          }}
        >
          Activate Celebration
        </GlassActionButton>

        <div className="h-11 flex items-center justify-center">
          {isGrandHour && (
            <GlassButton
              size="md"
              tint={0}
              onClick={() => void handleLaunchFireworks()}
              icon={<HugeiconsIcon icon={SparklesIcon} className="text-[#FBBF24]" />}
              iconPosition="start"
            >
              Launch Fireworks
            </GlassButton>
          )}
        </div>
      </div>
    </section>
  );
}
