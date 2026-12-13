import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Volume2, VolumeX } from 'lucide-react';
import { clockAudio } from './audio/clockAudio';
import { FlipUnit } from './components/FlipUnit';
import { StorybookParticles } from './components/StorybookParticles';
import { BirthdayStartedIntro } from './components/BirthdayStartedIntro';
import { HeartFillGame } from './components/HeartFillGame';
import { CakeCandlesGame } from './components/CakeCandlesGame';
import { BirthdayConfetti } from './components/BirthdayConfetti';
import { BirthdayCardFullscreen } from './components/BirthdayCardFullscreen';
import doomsdayBgImg from './assets/images/doomsday_bg_styled_1796647072566.jpg';

// Exact target: 12:00 AM December 14, 2026 IST (UTC+05:30)
const TARGET_EPOCH_MS = Date.parse('2026-12-14T00:00:00+05:30');
// 11:00 PM Dec 13, 2026 IST (Final Hour special mode)
const FINAL_HOUR_START_MS = TARGET_EPOCH_MS - 60 * 60 * 1000;
// 1:00 AM Dec 14, 2026 IST (End of 12 AM – 1 AM Grand Celebration window)
const GRAND_HOUR_END_MS = TARGET_EPOCH_MS + 60 * 60 * 1000;

type ExperiencePhase = 'countdown' | 'intro' | 'heart' | 'cake' | 'card';

interface TimeBreakdown {
  totalSeconds: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

interface FloatingWish {
  id: number;
  symbol: string;
  offsetX: number;
}

const FINAL_HOUR_WHISPERS = [
  'The final hour before 12:00 AM IST is ticking down ⚡',
  'Midnight celebration unlocks at 12:00 AM ✨',
  'Less than an hour until Happy Vaishnavi 🎐 Day begins 💓',
  'Send a victory star while the final minutes tick down ★',
];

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
  const [phase, setPhase] = useState<ExperiencePhase>('countdown');
  const [floatingWishes, setFloatingWishes] = useState<FloatingWish[]>([]);

  const breakdown = useMemo(() => getTimeBreakdown(nowMs), [nowMs]);
  const isFinalHour = nowMs >= FINAL_HOUR_START_MS && nowMs < TARGET_EPOCH_MS;
  const isGrandHour = nowMs >= TARGET_EPOCH_MS && nowMs < GRAND_HOUR_END_MS;
  const isFinalTenSeconds =
    isFinalHour && breakdown.totalSeconds > 0 && breakdown.totalSeconds <= 10;

  const prevBreakdownRef = useRef<TimeBreakdown | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const isGrandHourRef = useRef(isGrandHour);
  isGrandHourRef.current = isGrandHour;
  const finalHourChimedRef = useRef(false);
  const wishIdRef = useRef(0);
  const wishTimersRef = useRef<Set<number>>(new Set());

  const unlockAudio = useCallback(async (): Promise<boolean> => {
    const running = await clockAudio.unlock();
    setAudioUnlocked(running);
    return running;
  }, []);

  // Clean up any pending floating wish timers on unmount
  useEffect(() => {
    const timers = wishTimersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    };
  }, []);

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

    void tryUnlock();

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

  // Play gentle 11 PM final-hour entry chime once if crossed live
  useEffect(() => {
    if (isFinalHour && !finalHourChimedRef.current) {
      finalHourChimedRef.current = true;
      if (soundEnabledRef.current && clockAudio.isRunning()) {
        clockAudio.playFinalHourChime(0.78);
      }
    }
  }, [isFinalHour]);

  // Trigger exact Doomsday Clock tick-tock sounds during countdown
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

    if (phase !== 'countdown' || !activeAudio || breakdown.totalSeconds === 0) {
      return;
    }

    let extraFlips = 0;
    if (breakdown.minutes !== prev.minutes) extraFlips += 1;
    if (breakdown.hours !== prev.hours) extraFlips += 1;
    if (breakdown.days !== prev.days) extraFlips += 1;

    clockAudio.playTick({
      profile: 'doomsday',
      volume: 0.85,
      isEvenSecond: breakdown.seconds % 2 === 0,
      extraFlips,
    });

    if (breakdown.totalSeconds <= 5 && breakdown.totalSeconds >= 1) {
      clockAudio.playHeartTap(6 - breakdown.totalSeconds, 5, 0.55);
    }
  }, [breakdown, phase, soundEnabled, audioUnlocked]);

  // Hold 00:00:00:00 briefly so users opening after midnight see 00 first,
  // then launch the midnight celebration (Grand Celebration during 12 AM - 1 AM IST)
  useEffect(() => {
    if (phase !== 'countdown' || breakdown.totalSeconds !== 0) {
      return;
    }

    const timer = window.setTimeout(() => {
      setPhase('intro');
      if (soundEnabledRef.current && clockAudio.isRunning()) {
        if (isGrandHourRef.current) {
          clockAudio.playGrandMidnightFanfare(0.86);
        } else {
          clockAudio.playMidnightFanfare(0.82);
        }
      }
    }, 1350);

    return () => window.clearTimeout(timer);
  }, [phase, breakdown.totalSeconds]);

  const handleToggleSound = useCallback(async () => {
    if (!soundEnabled || !audioUnlocked) {
      setSoundEnabled(true);
      const ok = await unlockAudio();
      if (ok && phase === 'countdown') {
        clockAudio.playTick({
          profile: 'doomsday',
          volume: 0.85,
          isEvenSecond: true,
          extraFlips: 0,
        });
      }
      return;
    }

    setSoundEnabled(false);
  }, [soundEnabled, audioUnlocked, phase, unlockAudio]);

  const handleSendVictorySpark = useCallback(async () => {
    const id = ++wishIdRef.current;
    const symbols = ['★', '✨', '♥', '🔥'];
    const symbol = symbols[id % symbols.length];
    const offsetX = Math.round((Math.random() - 0.5) * 90);

    setFloatingWishes((prev) => [...prev.slice(-10), { id, symbol, offsetX }]);
    const cleanupId = window.setTimeout(() => {
      wishTimersRef.current.delete(cleanupId);
      setFloatingWishes((prev) => prev.filter((w) => w.id !== id));
    }, 1350);
    wishTimersRef.current.add(cleanupId);

    if (soundEnabledRef.current) {
      const ok = await unlockAudio();
      if (ok) {
        clockAudio.playHeartTap((id % 8) + 1, 8, 0.72);
      }
    }
  }, [unlockAudio]);

  const handleIntroContinue = useCallback(() => {
    setPhase('heart');
  }, []);

  const handleHeartComplete = useCallback(() => {
    setPhase('cake');
  }, []);

  const handleCandlesComplete = useCallback(async () => {
    setPhase('card');
    if (soundEnabledRef.current) {
      const ok = await unlockAudio();
      if (ok) {
        clockAudio.playBirthdayMelody(0.82);
      }
    }
  }, [unlockAudio]);

  const handleReplayBirthdaySong = useCallback(async () => {
    setSoundEnabled(true);
    const ok = await unlockAudio();
    if (ok) {
      clockAudio.playBirthdayMelody(0.82);
    }
  }, [unlockAudio]);

  const handleReplayMinigames = useCallback(() => {
    setPhase('heart');
  }, []);

  const soundActive = soundEnabled && audioUnlocked;
  const particleMode = isGrandHour
    ? 'grand-hour'
    : isFinalHour
      ? 'final-hour'
      : 'normal';

  const activeWhisper =
    FINAL_HOUR_WHISPERS[
      Math.floor(nowMs / 8000) % FINAL_HOUR_WHISPERS.length
    ];

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#0B0D13] select-none flex flex-col justify-center">
      {/* Deep Obsidian Slate Backdrop with Red Atmospheric Accents */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ${
          isGrandHour
            ? 'bg-gradient-to-b from-[#1D0C12] via-[#120C14] to-[#08090E]'
            : isFinalHour
              ? 'bg-gradient-to-b from-[#200D14] via-[#130C15] to-[#08090E]'
              : 'bg-gradient-to-b from-[#160C11] via-[#0F0D14] to-[#07080D]'
        }`}
      />

      {/* Subtle STEM Blueprint Coordinate Grid */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-65"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(248, 113, 113, 0.055) 1px, transparent 1px), linear-gradient(to bottom, rgba(248, 113, 113, 0.055) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      {/* Ambient Crimson Red & Warm Gold Glows */}
      <div
        aria-hidden="true"
        className="absolute -top-32 left-1/2 -translate-x-1/2 w-[90vw] max-w-4xl h-[420px] rounded-full bg-[#DC2626]/22 blur-[120px] pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-32 left-1/4 w-[60vw] max-w-2xl h-[340px] rounded-full bg-[#EF4444]/14 blur-[110px] pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute bottom-10 right-1/5 w-[45vw] max-w-xl h-[280px] rounded-full bg-[#F59E0B]/12 blur-[110px] pointer-events-none"
      />

      {/* Floating Starlight Particles (z-10, behind interactive stages) */}
      <StorybookParticles mode={particleMode} />

      {/* Celebratory Confetti Cannon on Final Card */}
      {phase === 'card' && <BirthdayConfetti />}

      {/* Simple, Modern Floating Sound Control */}
      <div className="fixed top-5 right-5 z-30 flex items-center">
        <button
          type="button"
          onClick={handleToggleSound}
          aria-label={soundActive ? 'Mute sound' : 'Turn sound on'}
          className={`inline-flex items-center gap-2 h-9 px-3.5 rounded-full text-xs sm:text-[13px] font-medium tracking-wide bg-[#11131B]/70 hover:bg-[#181B26]/85 backdrop-blur-xl border transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer shadow-[0_6px_20px_-6px_rgba(0,0,0,0.45)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF4444] ${
            soundActive
              ? 'border-white/15 text-white/95'
              : 'border-white/10 text-white/60 hover:text-white/85'
          }`}
        >
          {soundActive ? (
            <Volume2 className="w-3.5 h-3.5 shrink-0 text-[#EF4444]" strokeWidth={2} />
          ) : (
            <VolumeX className="w-3.5 h-3.5 shrink-0 text-white/50" strokeWidth={2} />
          )}
          <span>
            {!soundEnabled ? 'Muted' : audioUnlocked ? 'Sound On' : 'Enable Sound'}
          </span>
        </button>
      </div>

      {/* Stage 1: Clean Full-Screen Split-Flap Countdown */}
      {phase === 'countdown' && (
        <div className="relative z-20 w-full max-w-5xl mx-auto px-4 py-8 flex flex-col items-center text-center gap-6">
          {/* Subtle Crimson & Gold Glow Behind Clock Tiles */}
          <div
            aria-hidden="true"
            className={`absolute top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 w-[88%] max-w-2xl h-44 rounded-full blur-3xl pointer-events-none transition-opacity duration-500 ${
              isFinalHour
                ? 'bg-gradient-to-r from-[#DC2626]/35 via-[#FBBF24]/24 to-[#EF4444]/30'
                : 'bg-[#DC2626]/24'
            }`}
          />

          {/* Special After-11 PM IST Final Hour Header */}
          {isFinalHour && (
            <div className="relative space-y-1 max-w-lg px-2">
              <p className="font-display text-sm sm:text-base font-semibold text-[#FBBF24] drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
                {breakdown.totalSeconds <= 60
                  ? 'Final Minute to Midnight ✨'
                  : 'Final Hour · After 11 PM ⚡'}
              </p>
              <p className="text-xs sm:text-sm text-[#FEE2E2]/92 drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)]">
                {activeWhisper}
              </p>
            </div>
          )}

          <div className="relative flex items-start justify-center gap-2 sm:gap-4 md:gap-6">
            <FlipUnit value={breakdown.days} label="Days" onPhotoBackdrop />

            <span
              aria-hidden="true"
              className={`font-display font-bold text-3xl sm:text-5xl md:text-6xl text-[#FECACA] pt-7 sm:pt-10 md:pt-13 drop-shadow transition-opacity duration-200 ${
                breakdown.seconds % 2 === 0 ? 'opacity-90' : 'opacity-50'
              }`}
            >
              :
            </span>

            <FlipUnit value={breakdown.hours} label="Hours" onPhotoBackdrop />

            <span
              aria-hidden="true"
              className={`font-display font-bold text-3xl sm:text-5xl md:text-6xl text-[#FECACA] pt-7 sm:pt-10 md:pt-13 drop-shadow transition-opacity duration-200 ${
                breakdown.seconds % 2 === 0 ? 'opacity-90' : 'opacity-50'
              }`}
            >
              :
            </span>

            <FlipUnit value={breakdown.minutes} label="Minutes" onPhotoBackdrop />

            <span
              aria-hidden="true"
              className={`font-display font-bold text-3xl sm:text-5xl md:text-6xl text-[#F87171] pt-7 sm:pt-10 md:pt-13 drop-shadow transition-opacity duration-200 ${
                breakdown.seconds % 2 === 0 ? 'opacity-100' : 'opacity-55'
              }`}
            >
              :
            </span>

            <div className="relative">
              {isFinalTenSeconds && (
                <div
                  aria-hidden="true"
                  className="animate-final-pulse absolute -inset-2 rounded-3xl bg-[#FBBF24]/35 blur-xl pointer-events-none"
                />
              )}
              <FlipUnit
                value={breakdown.seconds}
                label="Seconds"
                accent
                onPhotoBackdrop
              />
            </div>
          </div>

          {/* Interactive 11 PM Victory Spark Control */}
          {isFinalHour && (
            <div className="relative flex items-center justify-center">
              {floatingWishes.map((wish) => (
                <span
                  key={wish.id}
                  aria-hidden="true"
                  className="animate-wish-float absolute -top-3 pointer-events-none text-lg sm:text-xl select-none drop-shadow"
                  style={{ left: `calc(50% + ${wish.offsetX}px)` }}
                >
                  {wish.symbol}
                </span>
              ))}

              <button
                type="button"
                onClick={() => void handleSendVictorySpark()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[#DC2626]/35 hover:bg-[#DC2626]/55 text-[#FEF2F2] border border-[#F87171]/55 backdrop-blur-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FBBF24]"
              >
                <Sparkles className="w-4 h-4 shrink-0 text-[#FBBF24]" />
                <span>Send Victory Star ★</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Stage 2: Midnight Intro (with Grand Fireworks during 12 AM - 1 AM IST) */}
      {phase === 'intro' && (
        <BirthdayStartedIntro
          isGrandHour={isGrandHour}
          soundEnabled={soundEnabled}
          onUnlockAudio={unlockAudio}
          onContinue={handleIntroContinue}
        />
      )}

      {/* Stage 3: Minigame 1 — Fill the Heart (50 Clicks) */}
      {phase === 'heart' && (
        <HeartFillGame
          soundEnabled={soundEnabled}
          onUnlockAudio={unlockAudio}
          onComplete={handleHeartComplete}
        />
      )}

      {/* Stage 4: Minigame 2 — Blow Out the Birthday Candles */}
      {phase === 'cake' && (
        <CakeCandlesGame
          soundEnabled={soundEnabled}
          onUnlockAudio={unlockAudio}
          onComplete={handleCandlesComplete}
        />
      )}

      {/* Stage 5: Full-Screen Celebration Card */}
      {phase === 'card' && (
        <BirthdayCardFullscreen
          portraitSrc={doomsdayBgImg}
          isGrandHour={isGrandHour}
          soundEnabled={soundEnabled}
          onUnlockAudio={unlockAudio}
          onReplaySong={handleReplayBirthdaySong}
          onReplayMinigames={handleReplayMinigames}
        />
      )}
    </main>
  );
}
