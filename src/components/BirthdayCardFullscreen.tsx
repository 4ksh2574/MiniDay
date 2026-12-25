import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  BookOpen01Icon,
  Compass01Icon,
  FavouriteIcon,
  PlayIcon,
  SparklesIcon,
  StarIcon,
} from '@hugeicons/core-free-icons';
import {
  Cake,
  Heart,
  Sparkles,
  Star,
} from 'lucide-react';
import { GlassButton, GlassCard } from '@/components/liquid-glass';
import { clockAudio } from '../audio/clockAudio';
import {
  formatIstDisplay,
  getContrastTextColor,
  getSoftAccentHex,
  hexToRgba,
  mixHex,
  normalizeHexColor,
  sanitizeImageSource,
  type CelebrationConfig,
} from '../config/celebrationConfig';
import { GrandFireworks } from './GrandFireworks';

interface BirthdayCardFullscreenProps {
  config: CelebrationConfig;
  isGrandHour: boolean;
  soundEnabled: boolean;
  onUnlockAudio: () => Promise<boolean>;
  onReplaySong: () => void;
  onReplayMinigames: () => void;
}

const FADE_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 1" preserveAspectRatio="none"><linearGradient id="f"><stop offset="0" stop-opacity="0"/><stop offset=".1"/><stop offset=".9"/><stop offset="1" stop-opacity="0"/></linearGradient><rect width="100" height="1" fill="url(#f)"/></svg>',
)}")`;

const fadeStyle: CSSProperties = {
  maskImage: FADE_MASK,
  WebkitMaskImage: FADE_MASK,
  maskSize: '100% 100%',
  WebkitMaskSize: '100% 100%',
  maskRepeat: 'no-repeat',
  WebkitMaskRepeat: 'no-repeat',
};

function MarqueeRow({
  shift,
  seconds,
  reverse = false,
  colours,
}: {
  shift: number;
  seconds: number;
  reverse?: boolean;
  colours: string[];
}) {
  const pills = [...colours, ...colours].map(
    (_, i) => colours[(i + shift) % colours.length],
  );
  return (
    <div
      data-glass-marquee
      className="flex w-max"
      style={
        {
          '--glass-marquee-duration': `${seconds}s`,
          animationDirection: reverse ? 'reverse' : undefined,
        } as CSSProperties
      }
    >
      {[0, 1].map((half) => (
        <div key={half} className="flex gap-3 pr-3">
          {pills.map((colour, i) => (
            <span
              key={i}
              className="h-12 w-24 shrink-0 rounded-full opacity-80"
              style={{ background: colour }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

const BASE_PILLARS = [
  {
    id: 'spark',
    label: 'Bright Spark',
    blessing:
      'Every big smile starts with your bright energy—keep exploring new horizons and shining effortlessly!',
  },
  {
    id: 'joy',
    label: 'Pure Joy',
    blessing:
      'Step by step, every little moment builds endless joy toward your brightest dreams and happiest days.',
  },
];

function CelebrationCrestIcon({
  className = 'w-6 h-6',
  accentColor = '#EF4444',
  softAccentColor = '#FCA5A5',
}: {
  className?: string;
  accentColor?: string;
  softAccentColor?: string;
}) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M18 3L31 8.5V17.5C31 25.2 25.4 30.8 18 33C10.6 30.8 5 25.2 5 17.5V8.5L18 3Z"
        fill={hexToRgba(accentColor, 0.16)}
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M18 11.5C16.2 9.4 12.6 9.8 11.5 12.6C10.5 15.2 12.6 18.6 18 22.8C23.4 18.6 25.5 15.2 24.5 12.6C23.4 9.8 19.8 9.4 18 11.5Z"
        fill={accentColor}
        stroke={softAccentColor}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BirthdayCardFullscreen({
  config,
  isGrandHour,
  soundEnabled,
  onUnlockAudio,
  onReplaySong,
  onReplayMinigames,
}: BirthdayCardFullscreenProps) {
  const [cardOpen, setCardOpen] = useState(false);
  const [activePillarId, setActivePillarId] = useState<string>('spark');
  const [beaconLit, setBeaconLit] = useState(true);
  const [playingTune, setPlayingTune] = useState(false);
  const [fireworksAuto, setFireworksAuto] = useState(isGrandHour);
  const [volleySignal, setVolleySignal] = useState(0);
  const [imageBroken, setImageBroken] = useState(false);
  const tuneTimerRef = useRef<number | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const accent = normalizeHexColor(config.accentColor, '#EF4444');
  const softAccent = getSoftAccentHex(accent);
  const contrastOnAccent = getContrastTextColor(accent);
  const midAccent = mixHex(accent, '#FFFFFF', 0.25);

  const safeCardImage = useMemo(
    () => sanitizeImageSource(config.finalCardImage),
    [config.finalCardImage],
  );
  const showPhoto = Boolean(safeCardImage) && !imageBroken;

  useEffect(() => {
    setImageBroken(false);
  }, [safeCardImage]);

  const buntingColors = useMemo(
    () => [accent, '#FBBF24', mixHex(accent, '#FB7185', 0.5), '#F8FAFC', '#34D399', softAccent],
    [accent, softAccent],
  );
  const ribbonColours = useMemo(
    () => [accent, '#ff6b3d', '#ffd60a', '#ff375f', '#30d158', '#bf5af2'],
    [accent],
  );

  useEffect(() => {
    setFireworksAuto(isGrandHour);
  }, [isGrandHour]);

  useEffect(() => {
    return () => {
      if (tuneTimerRef.current) window.clearTimeout(tuneTimerRef.current);
    };
  }, []);

  const handlePlayTuneClick = () => {
    onReplaySong();
    setPlayingTune(true);
    if (tuneTimerRef.current) window.clearTimeout(tuneTimerRef.current);
    tuneTimerRef.current = window.setTimeout(() => setPlayingTune(false), 13500);
  };

  const handleToggleCard = async () => {
    const next = !cardOpen;
    setCardOpen(next);
    if (soundEnabled) {
      const ok = await onUnlockAudio();
      if (ok && next) {
        clockAudio.playCardOpen(0.85);
      }
    }
  };

  const handleSelectPillar = async (id: string, index: number) => {
    setActivePillarId(id);
    if (soundEnabled) {
      const ok = await onUnlockAudio();
      if (ok) {
        clockAudio.playHeartTap(index + 4, 8, 0.75);
      }
    }
  };

  const handleToggleBeacon = async () => {
    const next = !beaconLit;
    setBeaconLit(next);
    if (soundEnabled) {
      const ok = await onUnlockAudio();
      if (ok && next) {
        clockAudio.playMagicShopChime(0.85);
      }
    }
  };

  const handleBurstSound = useCallback(() => {
    if (soundEnabledRef.current && clockAudio.isRunning()) {
      clockAudio.playFireworkBurst(0.5);
    }
  }, []);

  const handleLaunchFireworks = async () => {
    setVolleySignal((v) => v + 1);
    if (soundEnabled) {
      const ok = await onUnlockAudio();
      if (ok) {
        clockAudio.playFireworkBurst(0.85);
      }
    }
  };

  const formattedIst = formatIstDisplay(config.targetIsoIst);
  const messageParagraphs = config.cardMessage
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const celebrationPillars = [
    ...BASE_PILLARS,
    {
      id: 'dreams',
      label: config.occasionName,
      blessing: config.cardHighlightNote,
    },
  ];

  const activePillar =
    celebrationPillars.find((p) => p.id === activePillarId) ??
    celebrationPillars[0];

  return (
    <div className="relative z-20 h-dvh w-screen overflow-y-auto overscroll-contain px-4 sm:px-8 pt-20 pb-12 flex flex-col items-center">
      {/* Grand Midnight Hour Fireworks Layer (12 AM – 1 AM IST or on demand) */}
      {(fireworksAuto || volleySignal > 0) && (
        <GrandFireworks
          active={fireworksAuto}
          intensity={isGrandHour ? 'finale' : 'steady'}
          volleySignal={volleySignal}
          onBurstSound={handleBurstSound}
        />
      )}

      {/* Animated Swaying Celebration Bunting */}
      <div
        aria-hidden="true"
        data-glass-skip=""
        className="fixed top-0 inset-x-0 z-20 pointer-events-none flex justify-center overflow-hidden"
      >
        <svg
          viewBox="0 0 1200 72"
          className="w-full max-w-6xl h-14 sm:h-16 animate-bunting transform-gpu"
          preserveAspectRatio="none"
        >
          <path
            d="M0 6 Q300 32 600 12 T1200 8"
            fill="none"
            stroke="rgba(255, 240, 240, 0.55)"
            strokeWidth="2.5"
          />
          {Array.from({ length: 16 }, (_, i) => {
            const x = 35 + i * 74;
            const yOffset = Math.sin((i / 15) * Math.PI) * 10 + 10;
            const color = buntingColors[i % buntingColors.length];
            return (
              <polygon
                key={x}
                points={`${x - 18},${yOffset} ${x + 18},${yOffset} ${x},${yOffset + 34}`}
                fill={color}
                opacity="0.92"
              />
            );
          })}
        </svg>
      </div>

      {/* Liquid Glass Cards Stage with Sliding Ribbon Marquee Behind Rims */}
      <div
        data-bleed
        data-glass-stage=""
        className="relative my-auto shrink-0 w-full max-w-5xl flex flex-col items-center justify-center py-6 sm:py-10"
      >
        {/* Sliding Celebration Ribbons refracted along the GlassCard rims */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 flex flex-col justify-center gap-3 overflow-hidden"
          style={fadeStyle}
        >
          <MarqueeRow shift={0} seconds={40} colours={ribbonColours} />
          <MarqueeRow shift={3} seconds={48} reverse colours={ribbonColours} />
        </div>

        {!cardOpen ? (
          <GlassCard
            key="card-cover"
            live
            backdrop="[data-glass-stage]"
            tint={0.68}
            blur={4}
            className="animate-card-enter w-full max-w-xl p-8 sm:p-11 text-center relative"
          >
            {/* Twinkling Corner Stars */}
            <Star
              aria-hidden="true"
              className="animate-twinkle absolute top-6 left-6 w-4 h-4 text-[#FBBF24] fill-[#FBBF24]"
            />
            <Star
              aria-hidden="true"
              className="animate-twinkle absolute bottom-6 right-6 w-4 h-4"
              style={{ animationDelay: '0.9s', color: midAccent, fill: midAccent }}
            />

            <div className="relative z-10 flex flex-col items-center gap-5 py-2">
              {/* Twin Cake / Optional Photo Medallion + Celebration Crest Seal */}
              <div className="flex items-center justify-center gap-3">
                {showPhoto ? (
                  <div
                    className="animate-gentle-float w-20 h-20 rounded-full overflow-hidden border-2 shadow-md bg-black/30"
                    style={{ borderColor: hexToRgba(softAccent, 0.65) }}
                  >
                    <img
                      src={safeCardImage}
                      alt={config.occasionName}
                      onError={() => setImageBroken(true)}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="animate-gentle-float w-17 h-17 rounded-full bg-white/10 border border-white/25 flex items-center justify-center text-[#FBBF24] shadow-sm">
                    <Cake className="w-8 h-8" />
                  </div>
                )}

                <div
                  className="animate-gentle-float w-17 h-17 rounded-full border flex flex-col items-center justify-center shadow-sm"
                  style={{
                    animationDelay: '0.4s',
                    backgroundColor: hexToRgba(accent, 0.18),
                    borderColor: hexToRgba(softAccent, 0.45),
                    color: softAccent,
                  }}
                >
                  <CelebrationCrestIcon
                    className="w-7 h-7"
                    accentColor={accent}
                    softAccentColor={softAccent}
                  />
                  <span className="text-[9px] font-bold tracking-wider mt-0.5 text-white uppercase">
                    {config.shortBadge}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <p
                  className="text-xs sm:text-sm font-semibold"
                  style={{ color: softAccent }}
                >
                  {isGrandHour
                    ? `Midnight Grand Celebration · ${formattedIst.grandWindowLabel}`
                    : config.editionLabel}
                </p>
                <h1
                  className="font-display font-bold tracking-tight text-white text-balance leading-[1.12]"
                  style={{ fontSize: 'clamp(2rem, 4.6vw, 3rem)' }}
                >
                  {config.introHeadline}
                </h1>
                <p className="text-sm sm:text-base text-white/75 max-w-sm mx-auto leading-relaxed">
                  {config.cardCoverSubtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <GlassButton
                  size="lg"
                  material="tinted"
                  style={{ backgroundColor: accent, color: contrastOnAccent }}
                  onClick={handleToggleCard}
                  icon={<HugeiconsIcon icon={BookOpen01Icon} />}
                  iconPosition="start"
                >
                  Open Celebration Card
                </GlassButton>

                <GlassButton
                  size="lg"
                  tint={0}
                  backdrop="[data-glass-stage]"
                  except="[data-glass-host]"
                  onClick={handlePlayTuneClick}
                  icon={<HugeiconsIcon icon={PlayIcon} />}
                  iconPosition="start"
                >
                  {playingTune ? 'Playing…' : 'Play'}
                </GlassButton>

                <GlassButton
                  size="lg"
                  tint={0}
                  backdrop="[data-glass-stage]"
                  except="[data-glass-host]"
                  onClick={() => void handleLaunchFireworks()}
                  icon={<HugeiconsIcon icon={SparklesIcon} className="text-[#FBBF24]" />}
                  iconPosition="start"
                >
                  Launch Fireworks
                </GlassButton>
              </div>
            </div>
          </GlassCard>
        ) : (
          <div
            key="card-inside"
            className="animate-card-enter relative w-full flex flex-col lg:flex-row items-stretch justify-center gap-5"
          >
            {beaconLit && (
              <div
                aria-hidden="true"
                data-glass-skip=""
                className="pointer-events-none absolute -inset-8 rounded-[42px]"
                style={{
                  background: `radial-gradient(circle at 30% 45%, ${hexToRgba(accent, 0.24)}, transparent 68%)`,
                }}
              />
            )}

            {/* Left Liquid Glass Card: Keepsake Photo/Date Medallion & Spotlight */}
            <GlassCard
              live
              backdrop="[data-glass-stage]"
              except="[data-glass-host]"
              tint={0.66}
              blur={4}
              className="w-full lg:w-80 shrink-0 p-6 sm:p-7 flex flex-col items-center justify-between gap-6 text-center"
            >
              <div className="w-full flex items-center justify-between text-xs font-semibold text-white/70">
                <span className="uppercase">{config.shortBadge} · CELEBRATION</span>
                <span className="tabular-nums" style={{ color: softAccent }}>
                  {formattedIst.yearLabel}
                </span>
              </div>

              <div className="space-y-4 py-2 w-full flex flex-col items-center">
                {showPhoto ? (
                  <div
                    className="relative w-40 h-40 sm:w-44 sm:h-44 rounded-2xl overflow-hidden border shadow-[0_14px_34px_rgba(0,0,0,0.45)] bg-black/35"
                    style={{ borderColor: hexToRgba(softAccent, 0.45) }}
                  >
                    <img
                      src={safeCardImage}
                      alt={`${config.occasionName} keepsake`}
                      onError={() => setImageBroken(true)}
                      className="w-full h-full object-cover"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/20"
                    />
                    <Sparkles className="w-4 h-4 text-[#FBBF24] absolute top-2.5 right-2.5 drop-shadow animate-twinkle" />
                  </div>
                ) : (
                  <div
                    className="mx-auto w-24 h-24 rounded-full border border-white/25 flex items-center justify-center relative shadow-inner"
                    style={{
                      backgroundImage: `linear-gradient(135deg, ${hexToRgba(accent, 0.28)}, rgba(245,158,11,0.16), rgba(236,72,153,0.2))`,
                    }}
                  >
                    <Heart
                      className="w-11 h-11"
                      style={{ color: midAccent, fill: hexToRgba(accent, 0.35) }}
                    />
                    <Sparkles className="w-4 h-4 text-[#FBBF24] absolute top-3 right-3 animate-twinkle" />
                  </div>
                )}

                <div className="space-y-1">
                  <p className="font-display text-xl font-bold text-white">
                    {config.occasionName}
                  </p>
                  <p
                    className="text-xs sm:text-sm font-medium"
                    style={{ color: softAccent }}
                  >
                    {formattedIst.dateLabel}
                  </p>
                  <p className="text-xs text-white/70 leading-relaxed pt-1 max-w-[210px] mx-auto">
                    Make a wish, shine bright, and enjoy every magical moment
                    today.
                  </p>
                </div>
              </div>

              <div className="w-full flex flex-col items-center gap-3">
                <GlassButton
                  size="sm"
                  material={beaconLit ? 'tinted' : 'clear'}
                  tint={beaconLit ? undefined : 0}
                  backdrop={beaconLit ? undefined : '[data-glass-stage]'}
                  except={beaconLit ? undefined : '[data-glass-host]'}
                  className="w-full"
                  style={
                    beaconLit
                      ? { backgroundColor: accent, color: contrastOnAccent }
                      : undefined
                  }
                  onClick={handleToggleBeacon}
                  icon={<HugeiconsIcon icon={Compass01Icon} />}
                  iconPosition="start"
                >
                  {beaconLit ? 'Celebration Spotlight: On' : 'Enable Spotlight'}
                </GlassButton>

                <div className="flex items-center gap-2 text-xs text-white/60">
                  <span style={{ color: midAccent }}>
                    <CelebrationCrestIcon
                      className="w-4 h-4"
                      accentColor={accent}
                      softAccentColor={softAccent}
                    />
                  </span>
                  <span>{config.occasionName} Edition</span>
                </div>
              </div>
            </GlassCard>

            {/* Right Liquid Glass Card: Celebration Letter, Wishes & Controls */}
            <GlassCard
              live
              backdrop="[data-glass-stage]"
              except="[data-glass-host]"
              tint={0.68}
              blur={4}
              className="flex-1 p-6 sm:p-8 flex flex-col justify-between gap-6"
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <span
                    className="text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                    style={{ color: softAccent }}
                  >
                    <Sparkles className="w-4 h-4 shrink-0 text-[#FBBF24]" />
                    <span>
                      {isGrandHour
                        ? `Grand Celebration Hour · ${formattedIst.grandWindowLabel}`
                        : `${config.occasionName} Card`}
                    </span>
                  </span>

                  <button
                    type="button"
                    onClick={handleToggleCard}
                    className="text-xs font-medium text-white/65 hover:text-white underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Close Cover
                  </button>
                </div>

                <h1
                  className="font-display font-bold tracking-tight text-white text-balance leading-[1.12]"
                  style={{ fontSize: 'clamp(1.85rem, 3.8vw, 2.75rem)' }}
                >
                  {config.introHeadline}
                </h1>

                {/* Heartfelt Celebration Greeting Letter */}
                <div className="rounded-2xl bg-white/[0.06] border border-white/12 p-5 sm:p-6 space-y-3">
                  <p
                    className="font-display text-base sm:text-lg font-semibold"
                    style={{ color: softAccent }}
                  >
                    {config.cardGreetingTitle}
                  </p>
                  <div className="space-y-2.5 text-sm sm:text-[15px] text-white/85 leading-relaxed">
                    {messageParagraphs.map((para, idx) => (
                      <p
                        key={idx}
                        className={
                          idx === messageParagraphs.length - 1 &&
                          messageParagraphs.length > 1
                            ? 'font-medium text-white'
                            : undefined
                        }
                      >
                        {para}
                      </p>
                    ))}
                  </div>
                  <p className="font-display text-sm sm:text-base font-medium text-[#FBBF24] pt-1">
                    {config.cardSignOff}
                  </p>
                </div>

                {/* Interactive Celebration Wishes */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {celebrationPillars.map((pillar, index) => {
                      const active = pillar.id === activePillarId;
                      return (
                        <GlassButton
                          key={pillar.id}
                          size="xs"
                          material={active ? 'tinted' : 'clear'}
                          tint={active ? undefined : 0}
                          backdrop={active ? undefined : '[data-glass-stage]'}
                          except={active ? undefined : '[data-glass-host]'}
                          style={
                            active
                              ? { backgroundColor: accent, color: contrastOnAccent }
                              : undefined
                          }
                          onClick={() => void handleSelectPillar(pillar.id, index)}
                          icon={<HugeiconsIcon icon={StarIcon} />}
                          iconPosition="start"
                        >
                          {pillar.label}
                        </GlassButton>
                      );
                    })}
                  </div>
                  <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
                    {activePillar.blessing}
                  </p>
                </div>
              </div>

              {/* Action Bar */}
              <div className="pt-4 border-t border-white/15 flex flex-wrap items-center gap-2.5">
                <GlassButton
                  size="md"
                  material="tinted"
                  style={{ backgroundColor: accent, color: contrastOnAccent }}
                  onClick={handlePlayTuneClick}
                  icon={<HugeiconsIcon icon={PlayIcon} />}
                  iconPosition="start"
                >
                  {playingTune ? 'Playing Celebration Tune…' : 'Play Celebration Tune'}
                </GlassButton>

                <GlassButton
                  size="md"
                  tint={0}
                  backdrop="[data-glass-stage]"
                  except="[data-glass-host]"
                  onClick={() => void handleLaunchFireworks()}
                  icon={<HugeiconsIcon icon={SparklesIcon} className="text-[#FBBF24]" />}
                  iconPosition="start"
                >
                  Launch Fireworks
                </GlassButton>

                {isGrandHour && (
                  <GlassButton
                    size="md"
                    material={fireworksAuto ? 'tinted' : 'clear'}
                    tint={fireworksAuto ? undefined : 0}
                    backdrop={fireworksAuto ? undefined : '[data-glass-stage]'}
                    except={fireworksAuto ? undefined : '[data-glass-host]'}
                    className={fireworksAuto ? 'bg-emerald-600 text-white' : 'text-white'}
                    onClick={() => setFireworksAuto((prev) => !prev)}
                  >
                    {fireworksAuto ? 'Fireworks Show: On' : 'Fireworks Show: Off'}
                  </GlassButton>
                )}

                <GlassButton
                  size="md"
                  tint={0}
                  backdrop="[data-glass-stage]"
                  except="[data-glass-host]"
                  onClick={onReplayMinigames}
                  icon={<HugeiconsIcon icon={FavouriteIcon} style={{ color: midAccent }} />}
                  iconPosition="start"
                >
                  Replay Minigames
                </GlassButton>
              </div>
            </GlassCard>
          </div>
        )}
      </div>
    </div>
  );
}
