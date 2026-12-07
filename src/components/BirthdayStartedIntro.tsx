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
        <span className="animate-ring-expand absolute w-36 h-36 rounded-full border-2 border-[#C89BFF]/70" />
        <span
          className="animate-ring-expand absolute w-36 h-36 rounded-full border-2 border-[#FFE08A]/65"
          style={{ animationDelay: '0.65s' }}
        />
        {isGrandHour && (
          <span
            className="animate-ring-expand absolute w-44 h-44 rounded-full border-2 border-[#FF9BB0]/55"
            style={{ animationDelay: '1.15s' }}
          />
        )}

        {/* Twinkling corner sparkles */}
        <span className="animate-twinkle absolute -top-3 -left-5 text-[#FFE08A] text-sm">
          ✦
        </span>
        <span
          className="animate-twinkle absolute -bottom-2 -right-5 text-[#C89BFF] text-sm"
          style={{ animationDelay: '0.8s' }}
        >
          ✦
        </span>

        {/* Animated Clock Striking Midnight (12:00) */}
        <div
          className={`relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-[#211234]/85 backdrop-blur-md border-2 flex items-center justify-center ${
            isGrandHour
              ? 'border-[#FFE08A]/85 shadow-[0_0_55px_rgba(255,224,138,0.45),0_0_45px_rgba(184,132,255,0.55)]'
              : 'border-[#DFC6FF]/75 shadow-[0_0_45px_rgba(184,132,255,0.48)]'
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
                  stroke={i === 0 ? '#FFE08A' : 'rgba(255,230,238,0.6)'}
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
              stroke="#FFE08A"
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
              stroke="#FF9BB0"
              strokeWidth="2.8"
              strokeLinecap="round"
            />

            <circle cx="50" cy="50" r="4" fill="#FFF7F2" />
          </svg>
        </div>
      </div>

      {/* Festive Midnight Typography Reveal */}
      <div className="relative z-20 animate-intro-in space-y-3 max-w-xl">
        <p className="font-mono-tabular text-xs sm:text-sm font-semibold tracking-widest text-[#FFE08A] drop-shadow">
          {isGrandHour
            ? 'GRAND MIDNIGHT CELEBRATION · 12:00 AM – 1:00 AM IST'
            : '12:00:00 AM · DECEMBER 8, 2026'}
        </p>

        <h1
          className="font-display font-bold text-white text-balance leading-[1.12] drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)]"
          style={{ fontSize: 'clamp(2.15rem, 5.2vw, 3.65rem)' }}
        >
          Happy Mini 🎐 Day to You! 💓
        </h1>

        <p className="text-sm sm:text-base text-[#FFE7F0]/92 max-w-md mx-auto leading-relaxed drop-shadow">
          {isGrandHour
            ? 'The Borahae Purple Ocean fireworks are lit for the first golden hour of your birthday!'
            : 'Your birthday day has officially begun—let’s start your midnight celebration.'}
        </p>

        <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onContinue}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#FF9BB0] hover:bg-[#FF859F] text-[#231629] shadow-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF9BB0]"
          >
            <span>Start Celebration</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>

          {isGrandHour && (
            <button
              type="button"
              onClick={() => void handleLaunchFireworks()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#C49BFF]/25 hover:bg-[#C49BFF]/40 text-[#F7ECFF] border border-[#D7B8FF]/55 backdrop-blur-md shadow-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C49BFF]"
            >
              <Sparkles className="w-4 h-4 shrink-0 text-[#FFE08A]" />
              <span>Launch Fireworks</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
