import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { clockAudio } from './audio/clockAudio';
import { FlipUnit } from './components/FlipUnit';
import { StorybookParticles } from './components/StorybookParticles';
import doomsdayBgImg from './assets/images/doomsday_bg_styled_1796647072566.jpg';

// Exact target: 12:00 AM December 8, 2026 IST (UTC+05:30)
const TARGET_EPOCH_MS = Date.parse('2026-12-08T00:00:00+05:30');

interface TimeBreakdown {
  totalSeconds: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function getTimeBreakdown(nowMs: number): TimeBreakdown {
  const diffMs = Math.max(0, TARGET_EPOCH_MS - nowMs);
  const totalSeconds = Math.ceil(diffMs / 1000);

  return {
    totalSeconds,
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

export default function App() {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [bgError, setBgError] = useState(false);

  const breakdown = useMemo(() => getTimeBreakdown(nowMs), [nowMs]);
  const prevBreakdownRef = useRef<TimeBreakdown | null>(null);
  const hasPlayedFinaleRef = useRef(false);

  // Unlock Web Audio on mount if allowed, or on first pointer/key interaction
  useEffect(() => {
    let mounted = true;

    const tryUnlock = async () => {
      if (!soundEnabled) return;
      const running = await clockAudio.unlock();
      if (mounted && running) {
        setAudioUnlocked(true);
      }
    };

    tryUnlock();

    const handleFirstGesture = async () => {
      if (!soundEnabled) return;
      const running = await clockAudio.unlock();
      if (mounted && running) {
        setAudioUnlocked(true);
      }
    };

    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });

    return () => {
      mounted = false;
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, [soundEnabled]);

  // Precision second-aligned timer loop
  useEffect(() => {
    let timerId: number;

    const scheduleNext = () => {
      const current = Date.now();
      setNowMs(current);
      const msToNextSecond = 1000 - (current % 1000) + 8;
      timerId = window.setTimeout(scheduleNext, msToNextSecond);
    };

    scheduleNext();
    return () => window.clearTimeout(timerId);
  }, []);

  // Trigger mechanical clock click audio on every second change
  useEffect(() => {
    const prev = prevBreakdownRef.current;
    prevBreakdownRef.current = breakdown;

    if (!prev || prev.totalSeconds === breakdown.totalSeconds) {
      return;
    }

    const activeAudio = soundEnabled && clockAudio.isRunning();
    if (activeAudio !== audioUnlocked) {
      setAudioUnlocked(activeAudio);
    }

    if (breakdown.totalSeconds === 0) {
      if (activeAudio && !hasPlayedFinaleRef.current) {
        hasPlayedFinaleRef.current = true;
        clockAudio.playMidnightFanfare(0.8);
      }
      return;
    }

    if (!activeAudio) return;

    let extraFlips = 0;
    if (breakdown.minutes !== prev.minutes) extraFlips += 1;
    if (breakdown.hours !== prev.hours) extraFlips += 1;
    if (breakdown.days !== prev.days) extraFlips += 1;

    clockAudio.playTick({
      profile: 'flip',
      volume: 0.78,
      isEvenSecond: breakdown.seconds % 2 === 0,
      extraFlips,
    });
  }, [breakdown, soundEnabled, audioUnlocked]);

  const handleToggleSound = useCallback(async () => {
    if (!soundEnabled || !audioUnlocked) {
      setSoundEnabled(true);
      const ok = await clockAudio.unlock();
      setAudioUnlocked(ok);
      if (ok) {
        clockAudio.playTick({
          profile: 'flip',
          volume: 0.78,
          isEvenSecond: true,
          extraFlips: 0,
        });
      }
      return;
    }

    setSoundEnabled(false);
  }, [soundEnabled, audioUnlocked]);

  const soundActive = soundEnabled && audioUnlocked;
  const isMidnightReached = breakdown.totalSeconds === 0;

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#1D121B] select-none flex flex-col justify-end">
      {/* Full-Screen Blurred Ambient Fill from Background Image */}
      {!bgError ? (
        <>
          <img
            src={doomsdayBgImg}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setBgError(true)}
            className="absolute inset-0 w-full h-full object-cover object-center scale-110 blur-2xl opacity-60 pointer-events-none"
          />

          {/* Crisp Centered Portrait Blending Seamlessly into Full Screen */}
          <div
            aria-hidden="true"
            className="absolute inset-0 flex justify-center pointer-events-none"
          >
            <img
              src={doomsdayBgImg}
              alt="Countdown background"
              referrerPolicy="no-referrer"
              className="h-full w-full max-w-3xl object-cover object-[50%_10%] sm:[mask-image:linear-gradient(to_right,transparent,black_14%,black_86%,transparent)]"
            />
          </div>
        </>
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#3A2434] via-[#281824] to-[#170E15]"
        />
      )}

      {/* Measured Contrast Scrim for Crisp Lower-Third Clock Legibility */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#160D14]/92 via-[#160D14]/35 via-45% to-[#160D14]/20 pointer-events-none"
      />

      {/* Magical Storybook Particles (z-10, strictly behind z-20 clock units) */}
      <StorybookParticles />

      {/* Minimal Floating Sound Control */}
      <button
        type="button"
        onClick={handleToggleSound}
        aria-label={soundActive ? 'Mute clock click sound' : 'Enable clock click sound'}
        className={`fixed top-5 right-5 z-30 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold backdrop-blur-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF9BB0] ${
          soundActive
            ? 'bg-[#FF9BB0]/90 hover:bg-[#FF859F] text-[#231629]'
            : 'bg-[#231520]/75 hover:bg-[#231520]/90 text-[#FFF1F5] border border-white/20'
        }`}
      >
        {soundActive ? (
          <Volume2 className="w-4 h-4 shrink-0" />
        ) : (
          <VolumeX className="w-4 h-4 shrink-0" />
        )}
        <span>
          {!soundEnabled ? 'Muted' : audioUnlocked ? 'Sound On' : 'Enable Sound'}
        </span>
      </button>

      {/* Full-Screen Lower-Center Countdown Stage */}
      <div className="relative z-20 w-full max-w-5xl mx-auto px-4 pb-8 sm:pb-12 md:pb-14 flex flex-col items-center text-center gap-5">
        <div className="flex items-start justify-center gap-2 sm:gap-4 md:gap-6">
          <FlipUnit value={breakdown.days} label="Days" onPhotoBackdrop />

          <span
            aria-hidden="true"
            className="font-display font-bold text-3xl sm:text-5xl md:text-6xl text-[#FFE5EC]/80 pt-7 sm:pt-10 md:pt-13 drop-shadow"
          >
            :
          </span>

          <FlipUnit value={breakdown.hours} label="Hours" onPhotoBackdrop />

          <span
            aria-hidden="true"
            className="font-display font-bold text-3xl sm:text-5xl md:text-6xl text-[#FFE5EC]/80 pt-7 sm:pt-10 md:pt-13 drop-shadow"
          >
            :
          </span>

          <FlipUnit value={breakdown.minutes} label="Minutes" onPhotoBackdrop />

          <span
            aria-hidden="true"
            className="font-display font-bold text-3xl sm:text-5xl md:text-6xl text-[#FF9BB0] pt-7 sm:pt-10 md:pt-13 drop-shadow"
          >
            :
          </span>

          <FlipUnit
            value={breakdown.seconds}
            label="Seconds"
            accent
            onPhotoBackdrop
          />
        </div>

        <p className="font-display text-xs sm:text-sm font-medium tracking-wide text-[#FFE6EE]/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
          {isMidnightReached
            ? 'Midnight Has Arrived · December 8, 2026 · 12:00 AM IST'
            : '12:00 AM · December 8, 2026 IST'}
        </p>
      </div>
    </main>
  );
}
