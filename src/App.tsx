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

// Exact target: 12:00 AM December 8, 2026 IST (UTC+05:30)
const TARGET_EPOCH_MS = Date.parse('2026-12-08T00:00:00+05:30');
// 11:00 PM Dec 7, 2026 IST (Final Hour special mode)
const FINAL_HOUR_START_MS = TARGET_EPOCH_MS - 60 * 60 * 1000;
// 1:00 AM Dec 8, 2026 IST (End of 12 AM – 1 AM Grand Celebration window)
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
  'Lighting up the Purple Ocean before 12:00 AM IST 💜',
  'Magic Shop doors open for Mini at midnight ✨',
  'Less than an hour until Happy Mini 🎐 Day begins 💓',
  'Send a purple star while the final minutes tick down 🌷',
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

function BtsArmyCrest({ className = 'w-5 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 32"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <polygon points="8,4 18,9 18,23 8,28" />
      <polygon points="32,4 22,9 22,23 32,28" />
    </svg>
  );
}

export default function App() {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [phase, setPhase] = useState<ExperiencePhase>('countdown');
  const [bgError, setBgError] = useState(false);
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

  // Trigger mechanical clock clicks during countdown (plus final 5-second sparkle)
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
      profile: 'flip',
      volume: 0.78,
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
          profile: 'flip',
          volume: 0.78,
          isEvenSecond: true,
          extraFlips: 0,
        });
      }
      return;
    }

    setSoundEnabled(false);
  }, [soundEnabled, audioUnlocked, phase, unlockAudio]);

  const handleSendPurpleWish = useCallback(async () => {
    const id = ++wishIdRef.current;
    const symbols = ['💜', '✨', '🎐', '💓'];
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
    <main
      className={`relative h-dvh w-screen overflow-hidden bg-[#170F24] select-none flex flex-col ${
        phase === 'countdown' ? 'justify-end' : 'justify-center'
      }`}
    >
      {/* Full-Screen Blurred Ambient Fill from Background Image */}
      {!bgError ? (
        <>
          <img
            src={doomsdayBgImg}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setBgError(true)}
            className="absolute inset-0 w-full h-full object-cover object-center scale-110 blur-2xl opacity-55 pointer-events-none"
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
          className="absolute inset-0 bg-gradient-to-b from-[#2E1A47] via-[#211234] to-[#130A20]"
        />
      )}

      {/* Measured Borahae Violet-Plum Contrast Scrim */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 pointer-events-none transition-colors duration-500 ${
          phase === 'countdown'
            ? isFinalHour
              ? 'bg-gradient-to-t from-[#190B2A]/94 via-[#23103A]/44 via-50% to-[#160C24]/25'
              : 'bg-gradient-to-t from-[#160C24]/92 via-[#1B0F2C]/38 via-45% to-[#160C24]/25'
            : isGrandHour
              ? 'bg-[#170A28]/64'
              : 'bg-[#160C24]/58'
        }`}
      />

      {/* Magical Storybook & Borahae Particles (z-10, behind interactive stages) */}
      <StorybookParticles mode={particleMode} />

      {/* Celebratory Confetti Cannon on Birthday Card */}
      {phase === 'card' && <BirthdayConfetti />}

      {/* Minimal Top-Right Floating Sound Control */}
      <div className="fixed top-5 right-5 z-30 flex items-center">
        <button
          type="button"
          onClick={handleToggleSound}
          aria-label={soundActive ? 'Mute audio' : 'Enable audio'}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold backdrop-blur-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C89BFF] ${
            soundActive
              ? 'bg-[#C49BFF]/92 hover:bg-[#B482FF] text-[#1D0F30]'
              : 'bg-[#1C102B]/78 hover:bg-[#1C102B]/92 text-[#F5ECFF] border border-[#D4B8FF]/30'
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
      </div>

      {/* Stage 1: BTS ARMY Full-Screen Split-Flap Countdown */}
      {phase === 'countdown' && (
        <div className="relative z-20 w-full max-w-5xl mx-auto px-4 pb-8 sm:pb-12 md:pb-14 flex flex-col items-center text-center gap-4 sm:gap-5">
          {/* Subtle Borahae Glow Behind Clock Tiles (warmer & stronger after 11 PM IST) */}
          <div
            aria-hidden="true"
            className={`absolute bottom-6 left-1/2 -translate-x-1/2 w-[88%] max-w-2xl h-44 rounded-full blur-3xl pointer-events-none transition-opacity duration-500 ${
              isFinalHour
                ? 'bg-gradient-to-r from-[#9D6BFF]/35 via-[#FFE08A]/25 to-[#FF9BB0]/30'
                : 'bg-[#9D6BFF]/22'
            }`}
          />

          {/* Special After-11 PM IST Final Hour Header */}
          {isFinalHour && (
            <div className="relative space-y-1 max-w-lg px-2">
              <p className="font-display text-sm sm:text-base font-semibold text-[#FFE08A] drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
                {breakdown.totalSeconds <= 60
                  ? 'Final Minute to Mini Day ✨'
                  : 'Magic Shop Final Hour · After 11 PM 💜'}
              </p>
              <p className="text-xs sm:text-sm text-[#F5E8FF]/92 drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)]">
                {activeWhisper}
              </p>
            </div>
          )}

          <div className="relative flex items-start justify-center gap-2 sm:gap-4 md:gap-6">
            <FlipUnit value={breakdown.days} label="Days" onPhotoBackdrop />

            <span
              aria-hidden="true"
              className={`font-display font-bold text-3xl sm:text-5xl md:text-6xl text-[#EAD9FF] pt-7 sm:pt-10 md:pt-13 drop-shadow transition-opacity duration-200 ${
                breakdown.seconds % 2 === 0 ? 'opacity-90' : 'opacity-50'
              }`}
            >
              :
            </span>

            <FlipUnit value={breakdown.hours} label="Hours" onPhotoBackdrop />

            <span
              aria-hidden="true"
              className={`font-display font-bold text-3xl sm:text-5xl md:text-6xl text-[#EAD9FF] pt-7 sm:pt-10 md:pt-13 drop-shadow transition-opacity duration-200 ${
                breakdown.seconds % 2 === 0 ? 'opacity-90' : 'opacity-50'
              }`}
            >
              :
            </span>

            <FlipUnit value={breakdown.minutes} label="Minutes" onPhotoBackdrop />

            <span
              aria-hidden="true"
              className={`font-display font-bold text-3xl sm:text-5xl md:text-6xl text-[#C89BFF] pt-7 sm:pt-10 md:pt-13 drop-shadow transition-opacity duration-200 ${
                breakdown.seconds % 2 === 0 ? 'opacity-100' : 'opacity-55'
              }`}
            >
              :
            </span>

            <div className="relative">
              {isFinalTenSeconds && (
                <div
                  aria-hidden="true"
                  className="animate-final-pulse absolute -inset-2 rounded-3xl bg-[#FFE08A]/30 blur-xl pointer-events-none"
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

          <div className="relative flex flex-col items-center gap-3">
            <div className="flex items-center justify-center gap-2 text-xs sm:text-sm font-medium tracking-wide text-[#F3E8FF]/95 drop-shadow-[0_1px_6px_rgba(0,0,0,0.7)]">
              <BtsArmyCrest className="w-5 h-4 text-[#C89BFF]" />
              <span className="font-display">
                {isFinalHour
                  ? 'Final Hour Countdown · 12:00 AM Dec 8, 2026 IST 💜'
                  : 'ARMY Borahae Countdown · 12:00 AM Dec 8, 2026 IST 💜'}
              </span>
            </div>

            {/* Interactive 11 PM Wish Sparkle Control */}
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
                  onClick={() => void handleSendPurpleWish()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[#C49BFF]/24 hover:bg-[#C49BFF]/38 text-[#FAF2FF] border border-[#D8BEFF]/45 backdrop-blur-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFE08A]"
                >
                  <Sparkles className="w-4 h-4 shrink-0 text-[#FFE08A]" />
                  <span>Send Birthday Star 💜</span>
                </button>
              </div>
            )}
          </div>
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

      {/* Stage 5: Cute Full-Screen Animated BTS ARMY Birthday Card */}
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
