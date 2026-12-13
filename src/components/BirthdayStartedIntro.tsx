import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { clockAudio } from '../audio/clockAudio';
import { BirthdayConfetti } from './BirthdayConfetti';
import { GrandFireworks } from './GrandFireworks';

interface BirthdayStartedIntroProps {
  isGrandHour: boolean;
  soundEnabled: boolean;
  onUnlockAudio: () => Promise<boolean>;
  onContinue: () => void;
}

export function BirthdayStartedIntro({
  isGrandHour,
  soundEnabled,
  onUnlockAudio,
  onContinue,
}: BirthdayStartedIntroProps) {
  const [volleySignal, setVolleySignal] = useState(0);
  const [autoAdvancePaused, setAutoAdvancePaused] = useState(false);

  const onContinueRef = useRef(onContinue);
  onContinueRef.current = onContinue;

  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  useEffect(() => {
    if (autoAdvancePaused) return;
    const delayMs = isGrandHour ? 6500 : 4200;
    const timer = window.setTimeout(() => {
      onContinueRef.current();
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [isGrandHour, autoAdvancePaused]);

  const handleBurstSound = useCallback(() => {
    if (soundEnabledRef.current && clockAudio.isRunning()) {
      clockAudio.playFireworkBurst(0.65);
    }
  }, []);

  const handleLaunchFireworks = async () => {
    setAutoAdvancePaused(true);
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
      aria-label="Midnight Birthday Celebration Started"
      className="relative z-20 h-dvh w-screen flex flex-col items-center justify-center px-6 text-center overflow-hidden"
    >
      {/* Grand Midnight Hour (12 AM – 1 AM IST) Fireworks Show */}
      {isGrandHour && (
        <GrandFireworks
          active
          intensity="finale"
          volleySignal={volleySignal}
          onBurstSound={handleBurstSound}
        />
      )}

      {/* Festive Burst Confetti on 12 AM Transition */}
      <BirthdayConfetti />

      {/* Expanding Midnight Chime Halo Rings */}
      <div
        aria-hidden="true"
        className="relative flex items-center justify-center mb-6"
      >
        <span className="animate-ring-expand absolute w-36 h-36 rounded-full border-2 border-[#EF4444]/75" />
        <span
          className="animate-ring-expand absolute w-36 h-36 rounded-full border-2 border-[#FBBF24]/65"
          style={{ animationDelay: '0.65s' }}
        />
        {isGrandHour && (
          <span
            className="animate-ring-expand absolute w-44 h-44 rounded-full border-2 border-[#F87171]/60"
            style={{ animationDelay: '1.15s' }}
          />
        )}

        {/* Twinkling corner sparkles */}
        <span className="animate-twinkle absolute -top-3 -left-5 text-[#FBBF24] text-sm">
          ✦
        </span>
        <span
          className="animate-twinkle absolute -bottom-2 -right-5 text-[#F87171] text-sm"
          style={{ animationDelay: '0.8s' }}
        >
          ✦
        </span>

        {/* Animated Clock Striking Midnight (12:00) */}
        <div
          className={`relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[#150B0F]/88 backdrop-blur-md border-2 flex items-center justify-center ${
            isGrandHour
              ? 'border-[#FBBF24]/85 shadow-[0_0_55px_rgba(251,191,36,0.42),0_0_45px_rgba(239,68,68,0.52)]'
              : 'border-[#FCA5A5]/75 shadow-[0_0_45px_rgba(239,68,68,0.45)]'
          }`}
        >
          <svg viewBox="0 0 100 100" className="w-24 h-24 sm:w-28 sm:h-28">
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
                  stroke={i === 0 ? '#FBBF24' : 'rgba(254,202,202,0.65)'}
                  strokeWidth={i === 0 ? '3' : '1.8'}
                  strokeLinecap="round"
                />
              );
            })}

            {/* Hour hand locked at 12 */}
            <line
              x1="50"
              y1="50"
              x2="50"
              y2="27"
              stroke="#FBBF24"
              strokeWidth="3.5"
              strokeLinecap="round"
            />

            {/* Minute hand sweeping into 12:00 */}
            <line
              className="animate-clock-strike"
              x1="50"
              y1="50"
              x2="50"
              y2="16"
              stroke="#EF4444"
              strokeWidth="2.8"
              strokeLinecap="round"
            />

            <circle cx="50" cy="50" r="4" fill="#F8FAFC" />
          </svg>
        </div>
      </div>

      {/* Festive Midnight Typography Reveal */}
      <div className="relative z-20 animate-intro-in space-y-3 max-w-xl">
        <p className="font-mono-tabular text-xs sm:text-sm font-semibold tracking-widest text-[#FBBF24] drop-shadow">
          {isGrandHour
            ? 'MISSIONJEET GRAND CELEBRATION · 12:00 AM – 1:00 AM IST'
            : '12:00:00 AM · DECEMBER 14, 2026'}
        </p>

        <h1
          className="font-display font-bold text-white text-balance leading-[1.12] drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)]"
          style={{ fontSize: 'clamp(2.15rem, 5.2vw, 3.65rem)' }}
        >
          Happy Vaishnavi 🎐 Day to You! 💓
        </h1>

        <p className="text-sm sm:text-base text-[#FEE2E2]/92 max-w-md mx-auto leading-relaxed drop-shadow">
          {isGrandHour
            ? 'Celebration fireworks are lit for the opening golden hour!'
            : 'Your celebration day has officially begun—let’s dive into the midnight surprises.'}
        </p>

        <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onContinue}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#EF4444] hover:bg-[#DC2626] text-white shadow-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF4444]"
          >
            <span>Start Celebration</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>

          {isGrandHour && (
            <button
              type="button"
              onClick={() => void handleLaunchFireworks()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#DC2626]/35 hover:bg-[#DC2626]/55 text-[#FEF2F2] border border-[#F87171]/55 backdrop-blur-md shadow-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF4444]"
            >
              <Sparkles className="w-4 h-4 shrink-0 text-[#FBBF24]" />
              <span>Launch Fireworks</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
