import { memo, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowLeft02Icon, SparklesIcon } from '@hugeicons/core-free-icons';
import { Check, Lock, Move, RotateCcw, X } from 'lucide-react';
import { GlassButton } from '@/components/liquid-glass';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { clockAudio } from './audio/clockAudio';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  CELEBRATION_DOC_PATH,
  CELEBRATION_LIMITS,
  clampClockOffset,
  DEFAULT_CELEBRATION_CONFIG,
  EDITOR_PASSCODE,
  formatIstDisplay,
  getContrastTextColor,
  getSoftAccentHex,
  hexToRgba,
  mixHex,
  normalizeHexColor,
  sanitizeCelebrationConfig,
  sanitizeImageSource,
  type CelebrationConfig,
} from './config/celebrationConfig';
import { FlipUnit } from './components/FlipUnit';
import { StorybookParticles } from './components/StorybookParticles';
import { BirthdayStartedIntro } from './components/BirthdayStartedIntro';
import { HeartFillGame } from './components/HeartFillGame';
import { CakeCandlesGame } from './components/CakeCandlesGame';
import { BirthdayConfetti } from './components/BirthdayConfetti';
import { BirthdayCardFullscreen } from './components/BirthdayCardFullscreen';
import { SecretEditorModal } from './components/SecretEditorModal';

const DEFAULT_TARGET_EPOCH_MS = Date.parse(DEFAULT_CELEBRATION_CONFIG.targetIsoIst);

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

function getTimeBreakdown(nowMs: number, targetEpochMs: number): TimeBreakdown {
  const diffMs = Math.max(0, targetEpochMs - nowMs);
  const totalSeconds = Math.ceil(diffMs / 1000);

  return {
    totalSeconds,
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

const SoundSwitch = memo(Switch);

export default function App() {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [phase, setPhase] = useState<ExperiencePhase>('countdown');
  const [floatingWishes, setFloatingWishes] = useState<FloatingWish[]>([]);
  const [secretModalOpen, setSecretModalOpen] = useState(false);
  const [secretEditorOpen, setSecretEditorOpen] = useState(false);
  const [secretInput, setSecretInput] = useState('');
  const [secretError, setSecretError] = useState(false);
  const [celebrationConfig, setCelebrationConfig] = useState<CelebrationConfig>(
    DEFAULT_CELEBRATION_CONFIG,
  );
  const [previewOverride, setPreviewOverride] = useState<CelebrationConfig | null>(
    null,
  );
  const [unlockedPasscode, setUnlockedPasscode] = useState('');
  const [clockBgImageBroken, setClockBgImageBroken] = useState(false);
  const [repositioningClock, setRepositioningClock] = useState(false);
  const [repositionDraft, setRepositionDraft] = useState<CelebrationConfig | null>(
    null,
  );
  const [editorResumeDraft, setEditorResumeDraft] = useState<CelebrationConfig | null>(
    null,
  );
  const [firestoreError, setFirestoreError] = useState<Error | null>(null);
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    startOffX: number;
    startOffY: number;
  } | null>(null);

  if (firestoreError) {
    throw firestoreError;
  }

  const activeConfig = repositionDraft ?? previewOverride ?? celebrationConfig;

  const accent = normalizeHexColor(activeConfig.accentColor, '#EF4444');
  const softAccent = getSoftAccentHex(accent);
  const midAccent = mixHex(accent, '#FFFFFF', 0.25);
  const contrastOnAccent = getContrastTextColor(accent);
  const clockBgColor = normalizeHexColor(activeConfig.clockBgColor, '#0B0D13');
  const safeClockBgImage = useMemo(
    () => sanitizeImageSource(activeConfig.clockBgImage),
    [activeConfig.clockBgImage],
  );
  const hasClockBgPhoto = Boolean(safeClockBgImage) && !clockBgImageBroken;
  const isLightClockBg =
    !hasClockBgPhoto && getContrastTextColor(clockBgColor) === '#0B0D13';

  useEffect(() => {
    setClockBgImageBroken(false);
  }, [safeClockBgImage]);

  const targetEpochMs = useMemo(() => {
    const parsed = Date.parse(activeConfig.targetIsoIst);
    return Number.isNaN(parsed) ? DEFAULT_TARGET_EPOCH_MS : parsed;
  }, [activeConfig.targetIsoIst]);

  const finalHourStartMs = targetEpochMs - 60 * 60 * 1000;
  const grandHourEndMs = targetEpochMs + 60 * 60 * 1000;

  const formattedIst = useMemo(
    () => formatIstDisplay(activeConfig.targetIsoIst),
    [activeConfig.targetIsoIst],
  );

  const finalHourWhispers = useMemo(
    () => [
      `The final hour before ${formattedIst.timeLabel} IST is ticking down ⚡`,
      'Celebration unlocks right when the countdown hits zero ✨',
      `Less than an hour until ${activeConfig.occasionName} begins 💓`,
      'Send a victory star while the final minutes tick down ★',
    ],
    [activeConfig.occasionName, formattedIst.timeLabel],
  );

  const breakdown = useMemo(
    () => getTimeBreakdown(nowMs, targetEpochMs),
    [nowMs, targetEpochMs],
  );
  const isFinalHour = nowMs >= finalHourStartMs && nowMs < targetEpochMs;
  const isGrandHour = nowMs >= targetEpochMs && nowMs < grandHourEndMs;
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
  const secretTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const secretDownRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const secretModalOpenedAtRef = useRef(0);
  const secretInputRef = useRef<HTMLInputElement | null>(null);

  const unlockAudio = useCallback(async (): Promise<boolean> => {
    const running = await clockAudio.unlock();
    setAudioUnlocked(running);
    return running;
  }, []);

  // Real-time universal celebration config listener via Firestore
  useEffect(() => {
    const settingsRef = doc(db, CELEBRATION_DOC_PATH);
    const unsubscribe = onSnapshot(
      settingsRef,
      (snapshot) => {
        if (!snapshot.exists()) {
          setCelebrationConfig(DEFAULT_CELEBRATION_CONFIG);
          return;
        }
        setCelebrationConfig(sanitizeCelebrationConfig(snapshot.data()));
        setPreviewOverride(null);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, CELEBRATION_DOC_PATH);
        } catch (wrapped) {
          setFirestoreError(
            wrapped instanceof Error ? wrapped : new Error(String(wrapped)),
          );
        }
      },
    );
    return () => unsubscribe();
  }, []);

  // Reset final-hour chime state and return viewers to countdown if target moves into the future
  const prevTargetEpochRef = useRef(targetEpochMs);
  useEffect(() => {
    finalHourChimedRef.current = false;
    if (prevTargetEpochRef.current !== targetEpochMs) {
      prevTargetEpochRef.current = targetEpochMs;
      if (targetEpochMs > Date.now()) {
        setPhase('countdown');
      }
    }
  }, [targetEpochMs]);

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

  const handleSoundSwitchChange = useCallback(
    async (next: boolean) => {
      if (next) {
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
    },
    [phase, unlockAudio],
  );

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

  const handleBackToCountdown = useCallback(() => {
    setPreviewOverride(null);
    setPhase('countdown');
  }, []);

  const openSecretPrompt = useCallback(() => {
    secretTapRef.current = null;
    secretDownRef.current = null;
    secretModalOpenedAtRef.current = Date.now();
    setSecretInput('');
    setSecretError(false);
    setSecretModalOpen(true);
  }, []);

  const handleCloseSecretModal = useCallback(() => {
    secretTapRef.current = null;
    secretDownRef.current = null;
    setSecretModalOpen(false);
    setSecretInput('');
    setSecretError(false);
  }, []);

  const handleSecretBackdropClick = useCallback(() => {
    // Ignore the synthesized click event fired by the second tap that just opened this modal
    if (Date.now() - secretModalOpenedAtRef.current < 420) return;
    handleCloseSecretModal();
  }, [handleCloseSecretModal]);

  const handleSecretCornerPointerDown = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    secretDownRef.current = {
      x: e.clientX,
      y: e.clientY,
      pointerId: e.pointerId,
    };
  }, []);

  const handleSecretCornerPointerUp = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (!e.isPrimary) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.stopPropagation();

      const down = secretDownRef.current;
      secretDownRef.current = null;
      if (down && down.pointerId === e.pointerId) {
        const dragDist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
        if (dragDist > 28) return;
      }

      const now = performance.now();
      const prev = secretTapRef.current;
      if (
        prev &&
        now - prev.time >= 45 &&
        now - prev.time <= 600 &&
        Math.hypot(e.clientX - prev.x, e.clientY - prev.y) <= 96
      ) {
        openSecretPrompt();
        return;
      }

      secretTapRef.current = { time: now, x: e.clientX, y: e.clientY };
    },
    [openSecretPrompt],
  );

  const handleSecretCornerPointerCancel = useCallback(() => {
    secretDownRef.current = null;
  }, []);

  const handleSecretCornerDoubleClick = useCallback(() => {
    openSecretPrompt();
  }, [openSecretPrompt]);

  const handleSecretSubmit = useCallback(
    (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const entered = secretInput.trim();
      if (entered === EDITOR_PASSCODE) {
        setSecretModalOpen(false);
        setSecretInput('');
        setSecretError(false);
        setUnlockedPasscode(entered);
        setSecretEditorOpen(true);
        return;
      }

      setSecretError(true);
      setSecretInput('');
      secretInputRef.current?.focus();
    },
    [secretInput],
  );

  const handleCloseSecretEditor = useCallback(() => {
    setSecretEditorOpen(false);
    setEditorResumeDraft(null);
  }, []);

  const handleStartLiveReposition = useCallback((draftConfig: CelebrationConfig) => {
    setRepositionDraft(draftConfig);
    setSecretEditorOpen(false);
    setPhase('countdown');
    setRepositioningClock(true);
  }, []);

  const handleClockDragDown = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (!repositioningClock || !repositionDraft || e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      dragStartRef.current = {
        pointerX: e.clientX,
        pointerY: e.clientY,
        startOffX: repositionDraft.clockOffsetX,
        startOffY: repositionDraft.clockOffsetY,
      };
    },
    [repositioningClock, repositionDraft],
  );

  const handleClockDragMove = useCallback((e: PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start) return;
    const dxPct = ((e.clientX - start.pointerX) / Math.max(1, window.innerWidth)) * 100;
    const dyPct = ((e.clientY - start.pointerY) / Math.max(1, window.innerHeight)) * 100;
    let nextX = clampClockOffset(
      start.startOffX + dxPct,
      CELEBRATION_LIMITS.clockOffsetXMin,
      CELEBRATION_LIMITS.clockOffsetXMax,
    );
    let nextY = clampClockOffset(
      start.startOffY + dyPct,
      CELEBRATION_LIMITS.clockOffsetYMin,
      CELEBRATION_LIMITS.clockOffsetYMax,
    );
    if (Math.abs(nextX) < 1.2) nextX = 0;
    if (Math.abs(nextY) < 1.2) nextY = 0;
    setRepositionDraft((prev) =>
      prev ? { ...prev, clockOffsetX: nextX, clockOffsetY: nextY } : prev,
    );
  }, []);

  const handleClockDragUp = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragStartRef.current = null;
  }, []);

  const handleApplyReposition = useCallback(() => {
    if (repositionDraft) {
      setEditorResumeDraft(repositionDraft);
    }
    setRepositioningClock(false);
    setRepositionDraft(null);
    setSecretEditorOpen(true);
  }, [repositionDraft]);

  const handleCancelReposition = useCallback(() => {
    setRepositioningClock(false);
    setRepositionDraft(null);
    setSecretEditorOpen(true);
  }, []);

  const handleLaunchPreviewFromEditor = useCallback(
    async (previewConfig: CelebrationConfig) => {
      setPreviewOverride(previewConfig);
      setEditorResumeDraft(null);
      setSecretEditorOpen(false);
      setPhase('intro');
      if (soundEnabledRef.current) {
        const ok = await unlockAudio();
        if (ok) {
          if (isGrandHourRef.current) {
            clockAudio.playGrandMidnightFanfare(0.86);
          } else {
            clockAudio.playMidnightFanfare(0.82);
          }
        }
      }
    },
    [unlockAudio],
  );

  useEffect(() => {
    if (!secretModalOpen) return;
    const id = window.setTimeout(() => {
      secretInputRef.current?.focus();
    }, 30);
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        handleCloseSecretModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [secretModalOpen, handleCloseSecretModal]);

  const soundActive = soundEnabled && audioUnlocked;
  const particleMode = isGrandHour
    ? 'grand-hour'
    : isFinalHour
      ? 'final-hour'
      : 'normal';

  const activeWhisper =
    finalHourWhispers[
      Math.floor(nowMs / 8000) % finalHourWhispers.length
    ];

  return (
    <main
      className="relative h-dvh w-screen overflow-hidden select-none flex flex-col justify-center transition-colors duration-500"
      style={{ backgroundColor: clockBgColor }}
    >
      {/* Optional Custom Clock Background Image */}
      {hasClockBgPhoto && (
        <>
          <img
            src={safeClockBgImage}
            alt=""
            aria-hidden="true"
            data-glass-skip=""
            onError={() => setClockBgImageBroken(true)}
            className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
          />
          <div
            aria-hidden="true"
            data-glass-skip=""
            className="absolute inset-0 bg-black/45 pointer-events-none"
          />
        </>
      )}

      {/* Translucent Atmospheric Gradient Over Custom Clock Background */}
      <div
        aria-hidden="true"
        data-glass-skip=""
        className="absolute inset-0 pointer-events-none transition-opacity duration-700"
        style={{
          backgroundImage: isGrandHour
            ? `linear-gradient(to bottom, ${hexToRgba(accent, 0.24)} 0%, rgba(0, 0, 0, 0.2) 55%, rgba(0, 0, 0, 0.45) 100%)`
            : isFinalHour
              ? `linear-gradient(to bottom, ${hexToRgba(accent, 0.28)} 0%, rgba(0, 0, 0, 0.22) 55%, rgba(0, 0, 0, 0.45) 100%)`
              : `linear-gradient(to bottom, ${hexToRgba(accent, 0.14)} 0%, rgba(0, 0, 0, 0.14) 55%, rgba(0, 0, 0, 0.36) 100%)`,
        }}
      />

      {/* Subtle Coordinate Grid */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-65"
        style={{
          backgroundImage: `linear-gradient(to right, ${hexToRgba(midAccent, 0.065)} 1px, transparent 1px), linear-gradient(to bottom, ${hexToRgba(midAccent, 0.065)} 1px, transparent 1px)`,
          backgroundSize: '48px 48px',
        }}
      />

      {/* Ambient Accent & Warm Gold Glows (zero-blur radial gradients) */}
      <div
        aria-hidden="true"
        data-glass-skip=""
        className="absolute inset-0 pointer-events-none"
        style={{
          background: [
            `radial-gradient(ellipse 55% 38% at 50% 0%, ${hexToRgba(accent, 0.22)} 0%, transparent 72%)`,
            `radial-gradient(ellipse 42% 32% at 35% 100%, ${hexToRgba(accent, 0.14)} 0%, transparent 72%)`,
            'radial-gradient(ellipse 35% 28% at 75% 88%, rgba(245,158,11,0.12) 0%, transparent 72%)',
          ].join(', '),
        }}
      />

      {/* Floating Starlight Particles (z-10, behind interactive stages) */}
      <StorybookParticles mode={particleMode} accentColor={accent} />

      {/* Celebratory Confetti Cannon on Final Card */}
      {phase === 'card' && <BirthdayConfetti accentColor={accent} />}

      {/* Secret Top-Left Corner Double-Tap Zone */}
      {!secretModalOpen &&
        !secretEditorOpen &&
        !repositioningClock &&
        !(phase !== 'countdown' && breakdown.totalSeconds > 0) && (
          <div
            aria-hidden="true"
            data-glass-skip=""
            onPointerDown={handleSecretCornerPointerDown}
            onPointerUp={handleSecretCornerPointerUp}
            onPointerCancel={handleSecretCornerPointerCancel}
            onDoubleClick={handleSecretCornerDoubleClick}
            className="fixed top-0 left-0 z-40 h-32 w-32 sm:h-36 sm:w-36 bg-transparent touch-manipulation select-none"
          />
        )}

      {/* Back to Live Countdown (only shown during early pre-midnight vibe check) */}
      {phase !== 'countdown' && breakdown.totalSeconds > 0 && (
        <div className="fixed top-6 left-6 z-30 flex items-center">
          <GlassButton
            size="sm"
            tint={0}
            onClick={handleBackToCountdown}
            icon={<HugeiconsIcon icon={ArrowLeft02Icon} />}
            iconPosition="start"
          >
            Back to Clock
          </GlassButton>
        </div>
      )}

      {/* Liquid Glass Floating Sound Switch */}
      <div className="fixed top-6 right-7 sm:right-8 z-30 flex items-center">
        <SoundSwitch
          label=""
          ariaLabel={soundActive ? 'Mute sound' : 'Turn sound on'}
          size="md"
          theme={isLightClockBg ? 'light' : 'dark'}
          color={accent}
          checked={soundActive}
          onChange={handleSoundSwitchChange}
        />
      </div>

      {/* Stage 1: Clean Full-Screen Split-Flap Countdown (Repositionable) */}
      {phase === 'countdown' && (
        <>
          {/* Center axis snap guides shown only during live reposition mode */}
          {repositioningClock && (
            <div aria-hidden="true" data-glass-skip="" className="fixed inset-0 z-15 pointer-events-none">
              <div
                className={`absolute inset-y-0 left-1/2 -translate-x-1/2 w-px transition-colors ${
                  activeConfig.clockOffsetX === 0 ? 'bg-amber-400/75' : 'bg-white/20'
                }`}
              />
              <div
                className={`absolute inset-x-0 top-1/2 -translate-y-1/2 h-px transition-colors ${
                  activeConfig.clockOffsetY === 0 ? 'bg-amber-400/75' : 'bg-white/20'
                }`}
              />
            </div>
          )}

          <div
            onPointerDown={handleClockDragDown}
            onPointerMove={handleClockDragMove}
            onPointerUp={handleClockDragUp}
            onPointerCancel={handleClockDragUp}
            style={{
              transform: `translate3d(${activeConfig.clockOffsetX}vw, ${activeConfig.clockOffsetY}vh, 0)`,
            }}
            className={`relative z-20 w-full max-w-5xl mx-auto px-4 py-8 flex flex-col items-center text-center gap-6 ${
              repositioningClock
                ? 'cursor-grab active:cursor-grabbing touch-none ring-2 ring-dashed ring-amber-400/70 rounded-3xl bg-black/20'
                : 'transition-transform duration-300 ease-out'
            }`}
          >
            {repositioningClock && (
              <div className="pointer-events-none inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 bg-black/60 px-3 py-1 rounded-full border border-amber-400/40">
                <Move className="w-3.5 h-3.5" />
                <span className="tabular-nums">
                  Drag clock · X {activeConfig.clockOffsetX > 0 ? '+' : ''}
                  {activeConfig.clockOffsetX}% · Y {activeConfig.clockOffsetY > 0 ? '+' : ''}
                  {activeConfig.clockOffsetY}%
                </span>
              </div>
            )}
          {/* Subtle Accent & Gold Glow Behind Clock Tiles */}
          <div
            aria-hidden="true"
            className="absolute top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 w-[92%] max-w-3xl h-72 pointer-events-none transition-opacity duration-500"
            style={{
              background: isFinalHour
                ? `radial-gradient(ellipse 52% 48% at 50% 50%, rgba(251,191,36,0.24) 0%, ${hexToRgba(accent, 0.24)} 45%, transparent 75%)`
                : `radial-gradient(ellipse 52% 48% at 50% 50%, ${hexToRgba(accent, 0.24)} 0%, transparent 75%)`,
            }}
          />

          {/* Special Final Hour Header */}
          {isFinalHour && (
            <div className="relative space-y-1 max-w-lg px-2">
              <p className="font-display text-sm sm:text-base font-semibold text-[#FBBF24] drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
                {breakdown.totalSeconds <= 60
                  ? `Final Minute to ${activeConfig.occasionName} ✨`
                  : `Final Hour · ${activeConfig.occasionName} ⚡`}
              </p>
              <p
                className="text-xs sm:text-sm drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)]"
                style={{ color: isLightClockBg ? '#111827' : 'rgba(255,255,255,0.92)' }}
              >
                {activeWhisper}
              </p>
            </div>
          )}

          <div className="relative flex items-start justify-center gap-2 sm:gap-4 md:gap-6">
            <FlipUnit
              value={breakdown.days}
              label="Days"
              accentColor={accent}
              onPhotoBackdrop={!isLightClockBg}
            />

            <span
              aria-hidden="true"
              className={`font-display font-bold text-3xl sm:text-5xl md:text-6xl pt-7 sm:pt-10 md:pt-13 drop-shadow transition-opacity duration-200 ${
                breakdown.seconds % 2 === 0 ? 'opacity-90' : 'opacity-50'
              }`}
              style={{ color: softAccent }}
            >
              :
            </span>

            <FlipUnit
              value={breakdown.hours}
              label="Hours"
              accentColor={accent}
              onPhotoBackdrop={!isLightClockBg}
            />

            <span
              aria-hidden="true"
              className={`font-display font-bold text-3xl sm:text-5xl md:text-6xl pt-7 sm:pt-10 md:pt-13 drop-shadow transition-opacity duration-200 ${
                breakdown.seconds % 2 === 0 ? 'opacity-90' : 'opacity-50'
              }`}
              style={{ color: softAccent }}
            >
              :
            </span>

            <FlipUnit
              value={breakdown.minutes}
              label="Minutes"
              accentColor={accent}
              onPhotoBackdrop={!isLightClockBg}
            />

            <span
              aria-hidden="true"
              className={`font-display font-bold text-3xl sm:text-5xl md:text-6xl pt-7 sm:pt-10 md:pt-13 drop-shadow transition-opacity duration-200 ${
                breakdown.seconds % 2 === 0 ? 'opacity-100' : 'opacity-55'
              }`}
              style={{ color: midAccent }}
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
                accentColor={accent}
                onPhotoBackdrop={!isLightClockBg}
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

              <GlassButton
                size="md"
                tint={0}
                onClick={() => void handleSendVictorySpark()}
                icon={<HugeiconsIcon icon={SparklesIcon} className="text-[#FBBF24]" />}
                iconPosition="start"
              >
                Send Victory Star ★
              </GlassButton>
            </div>
          )}
        </div>
        </>
      )}

      {/* Live On-Screen Reposition Toolbar */}
      {repositioningClock && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#130D12]/92 border border-white/15 backdrop-blur-md shadow-[0_18px_45px_rgba(0,0,0,0.65)]">
          <button
            type="button"
            onClick={() =>
              setRepositionDraft((prev) =>
                prev ? { ...prev, clockOffsetX: 0, clockOffsetY: 0 } : prev,
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Center</span>
          </button>
          <button
            type="button"
            onClick={handleCancelReposition}
            className="px-3 py-1.5 rounded-xl text-xs font-medium text-white/75 hover:text-white hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApplyReposition}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold shadow cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: accent, color: contrastOnAccent }}
          >
            <Check className="w-3.5 h-3.5" />
            <span>Done</span>
          </button>
        </div>
      )}

      {/* Stage 2: Celebration Intro */}
      {phase === 'intro' && (
        <BirthdayStartedIntro
          config={activeConfig}
          isGrandHour={isGrandHour}
          soundEnabled={soundEnabled}
          onUnlockAudio={unlockAudio}
          onContinue={handleIntroContinue}
        />
      )}

      {/* Stage 3: Minigame 1 — Fill the Heart (50 Clicks) */}
      {phase === 'heart' && (
        <HeartFillGame
          config={activeConfig}
          soundEnabled={soundEnabled}
          onUnlockAudio={unlockAudio}
          onComplete={handleHeartComplete}
        />
      )}

      {/* Stage 4: Minigame 2 — Blow Out the Candles */}
      {phase === 'cake' && (
        <CakeCandlesGame
          config={activeConfig}
          soundEnabled={soundEnabled}
          onUnlockAudio={unlockAudio}
          onComplete={handleCandlesComplete}
        />
      )}

      {/* Stage 5: Full-Screen Celebration Card */}
      {phase === 'card' && (
        <BirthdayCardFullscreen
          config={activeConfig}
          isGrandHour={isGrandHour}
          soundEnabled={soundEnabled}
          onUnlockAudio={unlockAudio}
          onReplaySong={handleReplayBirthdaySong}
          onReplayMinigames={handleReplayMinigames}
        />
      )}

      {/* Secret Passcode Prompt Modal */}
      {secretModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="secret-passcode-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              handleSecretBackdropClick();
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm px-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleSecretSubmit(e)}
            className="w-full max-w-xs rounded-2xl bg-[#140D12]/95 border border-white/15 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.75)] flex flex-col gap-4 text-center"
          >
            <div className="flex items-center justify-between">
              <div
                className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider uppercase"
                style={{ color: softAccent }}
              >
                <Lock className="w-3.5 h-3.5" style={{ color: accent }} />
                <span id="secret-passcode-title">Secret Access</span>
              </div>
              <button
                type="button"
                onClick={handleCloseSecretModal}
                aria-label="Close"
                className="p-1 rounded-lg text-white/55 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="secret-code-input" className="sr-only">
                Enter password
              </label>
              <input
                ref={secretInputRef}
                id="secret-code-input"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={8}
                placeholder="Enter password"
                value={secretInput}
                onChange={(e) => {
                  setSecretInput(e.target.value);
                  if (secretError) setSecretError(false);
                }}
                className={`w-full h-11 px-4 rounded-xl bg-white/[0.06] border text-center font-mono-tabular text-base tracking-[0.35em] text-white placeholder:tracking-normal placeholder:text-sm placeholder:text-white/35 focus:outline-none focus:ring-2 transition-colors ${
                  secretError
                    ? 'border-[#EF4444] focus:ring-[#EF4444]/40'
                    : 'border-white/15 focus:border-white/45 focus:ring-white/20'
                }`}
              />
              {secretError && (
                <p className="text-xs font-medium text-[#FCA5A5]">
                  Incorrect password. Try again.
                </p>
              )}
            </div>

            <GlassButton
              type="submit"
              size="md"
              material="tinted"
              className="w-full"
              style={{ backgroundColor: accent, color: contrastOnAccent }}
            >
              Unlock
            </GlassButton>
          </form>
        </div>
      )}

      {/* Secret Universal Celebration Studio Modal (unlocked via passcode 2574) */}
      <SecretEditorModal
        open={secretEditorOpen}
        config={activeConfig}
        initialDraftOverride={editorResumeDraft}
        unlockedPasscode={unlockedPasscode}
        onClose={handleCloseSecretEditor}
        onStartLiveReposition={handleStartLiveReposition}
        onLaunchPreview={(previewConfig) =>
          void handleLaunchPreviewFromEditor(previewConfig)
        }
      />
    </main>
  );
}
