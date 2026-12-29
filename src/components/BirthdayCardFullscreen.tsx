import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Heart,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { clockAudio } from '../audio/clockAudio';
import {
  formatIstDisplay,
  getContrastTextColor,
  getInkAccentForPaper,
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

function CornerFiligree({
  className = '',
  color,
}: {
  className?: string;
  color: string;
}) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M3 37V12C3 7.03 7.03 3 12 3H37"
        stroke={color}
        strokeWidth="1.2"
        strokeOpacity="0.65"
      />
      <path
        d="M9 28V14C9 11.24 11.24 9 14 9H28"
        stroke={color}
        strokeWidth="0.85"
        strokeOpacity="0.45"
      />
      <circle cx="3" cy="3" r="1.8" fill={color} fillOpacity="0.7" />
    </svg>
  );
}

function WaxSealBadge({
  accentColor,
  label,
}: {
  accentColor: string;
  label: string;
}) {
  const darkRim = mixHex(accentColor, '#120808', 0.44);
  const brightHighlight = mixHex(accentColor, '#FFFFFF', 0.32);
  const ink = getContrastTextColor(accentColor) === '#0B0D13' ? '#1E1410' : '#FFF7ED';

  return (
    <div
      className="animate-wax-seal relative inline-flex items-center justify-center w-20 h-20 select-none"
      aria-hidden="true"
    >
      <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-[0_6px_12px_rgba(32,16,12,0.34)]">
        <defs>
          <radialGradient id="wax-grad" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor={brightHighlight} />
            <stop offset="48%" stopColor={accentColor} />
            <stop offset="100%" stopColor={darkRim} />
          </radialGradient>
        </defs>
        {/* Organic poured-wax outer edge */}
        <path
          d="M50 5 C60 4 68 9 76 13 C84 18 93 26 94 37 C96 48 93 58 90 68 C87 78 78 86 68 90 C58 95 45 96 34 92 C23 89 14 81 10 71 C5 61 5 49 7 38 C9 27 17 17 27 12 C35 8 42 6 50 5 Z"
          fill="url(#wax-grad)"
        />
        {/* Pressed inner seal ring */}
        <circle
          cx="50"
          cy="50"
          r="33"
          fill="none"
          stroke={ink}
          strokeOpacity="0.32"
          strokeWidth="1.6"
        />
        <circle
          cx="50"
          cy="50"
          r="29"
          fill="none"
          stroke={darkRim}
          strokeOpacity="0.35"
          strokeWidth="1.2"
        />
        {/* Embossed crest heart */}
        <path
          d="M50 31 C45 25 36 27 34 34 C32 41 39 49 50 57 C61 49 68 41 66 34 C64 27 55 25 50 31 Z"
          fill={ink}
          fillOpacity="0.28"
          stroke={ink}
          strokeOpacity="0.88"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className="absolute bottom-[17px] text-[7.5px] font-bold tracking-[0.14em] uppercase"
        style={{ color: ink }}
      >
        {label.slice(0, 8)}
      </span>
    </div>
  );
}

function HairlineOrnament({ color }: { color: string }) {
  return (
    <div aria-hidden="true" className="flex items-center gap-3 w-full">
      <span
        className="flex-1 h-px"
        style={{ backgroundColor: hexToRgba(color, 0.28) }}
      />
      <svg viewBox="0 0 16 16" className="w-3 h-3 shrink-0" fill="none">
        <path
          d="M8 1L10.2 5.8L15 8L10.2 10.2L8 15L5.8 10.2L1 8L5.8 5.8L8 1Z"
          fill={color}
          fillOpacity="0.68"
        />
      </svg>
      <span
        className="flex-1 h-px"
        style={{ backgroundColor: hexToRgba(color, 0.28) }}
      />
    </div>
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
  const [ribbonVisible, setRibbonVisible] = useState(true);
  const [playingTune, setPlayingTune] = useState(false);
  const [fireworksAuto, setFireworksAuto] = useState(isGrandHour);
  const [volleySignal, setVolleySignal] = useState(0);
  const [imageBroken, setImageBroken] = useState(false);
  const tuneTimerRef = useRef<number | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const accent = normalizeHexColor(config.accentColor, '#EF4444');
  const paperInkAccent = useMemo(() => getInkAccentForPaper(accent), [accent]);
  const foilGold = '#B68A4C';
  const contrastOnAccent = getContrastTextColor(accent);

  const safeCardImage = useMemo(
    () => sanitizeImageSource(config.finalCardImage),
    [config.finalCardImage],
  );
  const showPhoto = Boolean(safeCardImage) && !imageBroken;

  useEffect(() => {
    setImageBroken(false);
  }, [safeCardImage]);

  const buntingColors = useMemo(
    () => [accent, '#E8B84B', mixHex(accent, '#FB7185', 0.45), '#FAF5EB', '#3B9E78', mixHex(accent, '#FFFFFF', 0.42)],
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
        clockAudio.playHeartTap(index + 4, 8, 0.72);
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
      {/* Grand Midnight Hour Fireworks Layer */}
      {(fireworksAuto || volleySignal > 0) && (
        <GrandFireworks
          active={fireworksAuto}
          intensity={isGrandHour ? 'finale' : 'steady'}
          volleySignal={volleySignal}
          accentColor={accent}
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
            stroke="rgba(255, 244, 232, 0.55)"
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

      {/* Physical Greeting Card Stage */}
      <div className="relative my-auto shrink-0 w-full max-w-4xl flex flex-col items-center gap-6 py-4 sm:py-6">
        {!cardOpen ? (
          /* ---------------- CLOSED PHYSICAL FOLDED CARD COVER ---------------- */
          <div className="relative w-full max-w-[460px] animate-greeting-spread">
            {/* Soft tabletop ambient warmth underneath card */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-8 -z-10"
              style={{
                background: `radial-gradient(ellipse 68% 60% at 50% 56%, ${hexToRgba(accent, 0.22)}, transparent 74%)`,
              }}
            />

            {/* Stacked folded back sheet edge peeking on right */}
            <div
              aria-hidden="true"
              className="absolute inset-0 translate-x-[6px] translate-y-[4px] rounded-[6px] bg-[#E5DCCA] border border-[#D4C7AE] shadow-[0_28px_65px_rgba(0,0,0,0.62)]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 translate-x-[3px] translate-y-[2px] rounded-[6px] bg-[#EFE8DA] border border-[#DCD0B9]"
            />

            {/* Front Cotton Cardstock Cover */}
            <div className="stationery-paper relative rounded-[6px] border border-[#DFD4BF] shadow-[0_18px_42px_rgba(0,0,0,0.45),inset_1px_0_0_rgba(255,255,255,0.8)] p-4 sm:p-5">
              {/* Folded left spine crease highlight */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-5 rounded-l-[6px]"
                style={{
                  background:
                    'linear-gradient(to right, rgba(96,74,48,0.16) 0%, rgba(96,74,48,0.05) 36%, rgba(255,255,255,0.28) 65%, transparent 100%)',
                }}
              />

              {/* Embossed Double Gold Foil Border Frame */}
              <div
                className="relative rounded-[3px] border px-6 py-8 sm:px-8 sm:py-10 flex flex-col items-center text-center gap-5"
                style={{ borderColor: hexToRgba(foilGold, 0.5) }}
              >
                {/* Delicate inner rule */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-[5px] rounded-[2px] border"
                  style={{ borderColor: hexToRgba(foilGold, 0.24) }}
                />

                {/* Corner filigree flourishes */}
                <CornerFiligree color={foilGold} className="absolute top-2.5 left-2.5 w-7 h-7 pointer-events-none" />
                <CornerFiligree color={foilGold} className="absolute top-2.5 right-2.5 w-7 h-7 rotate-90 pointer-events-none" />
                <CornerFiligree color={foilGold} className="absolute bottom-2.5 left-2.5 w-7 h-7 -rotate-90 pointer-events-none" />
                <CornerFiligree color={foilGold} className="absolute bottom-2.5 right-2.5 w-7 h-7 rotate-180 pointer-events-none" />

                {/* Top Edition Line */}
                <p
                  className="text-[11px] font-semibold tracking-[0.2em] uppercase"
                  style={{ color: paperInkAccent }}
                >
                  {isGrandHour
                    ? `Midnight Edition · ${formattedIst.grandWindowLabel}`
                    : config.editionLabel}
                </p>

                {/* Tipped-In Keepsake Photo Print OR Wax Seal Medallion */}
                {showPhoto ? (
                  <div className="relative py-1">
                    {/* Tiny translucent tape piece at top */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 z-10 w-14 h-4 rotate-[-2deg] rounded-[1px]"
                      style={{
                        backgroundColor: 'rgba(235, 222, 194, 0.72)',
                        boxShadow: '0 1px 2px rgba(45,30,15,0.12)',
                      }}
                    />
                    <div className="bg-white p-2 pb-4 rounded-[2px] shadow-[0_10px_22px_rgba(32,20,10,0.22)] border border-[#EAE2D3] rotate-[-1.5deg]">
                      <div className="w-40 h-40 sm:w-44 sm:h-44 overflow-hidden bg-[#F1ECE2]">
                        <img
                          src={safeCardImage}
                          alt={config.occasionName}
                          onError={() => setImageBroken(true)}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <p className="font-serif-card italic text-xs text-[#6B5B4B] mt-2">
                        {formattedIst.dateLabel}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="py-1">
                    <WaxSealBadge accentColor={accent} label={config.shortBadge} />
                  </div>
                )}

                {/* Cover Title & Message */}
                <div className="space-y-2 max-w-xs">
                  <h1
                    className="font-serif-card font-bold text-[#241B16] text-balance leading-[1.08]"
                    style={{ fontSize: 'clamp(2.1rem, 5vw, 2.85rem)' }}
                  >
                    {config.introHeadline}
                  </h1>
                  <HairlineOrnament color={foilGold} />
                  <p className="font-serif-card italic text-[17px] sm:text-lg text-[#5B4D41] leading-relaxed pt-1">
                    {config.cardCoverSubtitle}
                  </p>
                </div>

                {/* Classic Tactile Open Card Button */}
                <button
                  type="button"
                  onClick={() => void handleToggleCard()}
                  className="mt-1 inline-flex items-center gap-2 px-6 py-2.5 rounded-[4px] text-sm font-semibold tracking-wide shadow-[0_6px_16px_rgba(30,18,12,0.22)] hover:brightness-105 active:translate-y-px transition-all cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: accent,
                    color: contrastOnAccent,
                  }}
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Open Card</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* ---------------- OPENED TWO-PAGE BI-FOLD GREETING CARD ---------------- */
          <div className="relative w-full animate-greeting-spread">
            {/* Soft warm shadow beneath spread */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-8 -z-10"
              style={{
                background: `radial-gradient(ellipse 65% 58% at 50% 52%, ${hexToRgba(accent, 0.16)}, transparent 74%)`,
              }}
            />

            {/* Backing cover thickness peeking slightly around the open spread */}
            <div className="relative rounded-[7px] bg-[#E3D9C6] p-[4px] shadow-[0_32px_72px_rgba(0,0,0,0.68),0_8px_20px_rgba(0,0,0,0.4)]">
              <div className="relative flex flex-col lg:flex-row rounded-[4px] overflow-hidden border border-[#D8CCB5]">
                {/* Optional Satin Ribbon Bookmark Draped Down Spine */}
                {ribbonVisible && (
                  <div
                    aria-hidden="true"
                    className="hidden lg:block pointer-events-none absolute top-0 left-[38%] -translate-x-1/2 z-20 w-4 h-24 shadow-md"
                    style={{
                      backgroundColor: accent,
                      clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%)',
                    }}
                  />
                )}

                {/* Center Fold Spine Shadow (Desktop vertical / Mobile horizontal) */}
                <div
                  aria-hidden="true"
                  className="hidden lg:block pointer-events-none absolute inset-y-0 left-[38%] -translate-x-1/2 z-10 w-10"
                  style={{
                    background:
                      'linear-gradient(to right, transparent 0%, rgba(88,68,44,0.06) 28%, rgba(72,54,34,0.19) 49%, rgba(255,255,255,0.42) 52%, rgba(88,68,44,0.05) 72%, transparent 100%)',
                  }}
                />

                {/* LEFT INSIDE PAGE: Keepsake Photo Print / Wax Crest */}
                <div className="stationery-paper-inner relative w-full lg:w-[38%] shrink-0 px-7 py-8 sm:px-9 sm:py-10 flex flex-col items-center justify-between text-center gap-6 border-b lg:border-b-0 lg:border-r border-[#DFD3BD]">
                  <div className="w-full flex items-center justify-between text-[10.5px] font-semibold tracking-[0.18em] uppercase text-[#7B6B5B]">
                    <span>{config.shortBadge}</span>
                    <span className="tabular-nums" style={{ color: paperInkAccent }}>
                      {formattedIst.yearLabel}
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-5 my-auto py-2">
                    {showPhoto ? (
                      <div className="relative">
                        {/* Photo corners holding the tipped-in print */}
                        <div className="bg-white p-2.5 pb-4 rounded-[2px] border border-[#E7DEC9] shadow-[0_12px_26px_rgba(40,26,12,0.18)] rotate-[-1deg]">
                          <div className="w-44 h-44 sm:w-48 sm:h-48 overflow-hidden bg-[#F1ECE2]">
                            <img
                              src={safeCardImage}
                              alt={`${config.occasionName} keepsake`}
                              onError={() => setImageBroken(true)}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <p className="font-serif-card italic text-sm text-[#5F5042] mt-2.5">
                            {config.occasionName} · {formattedIst.monthDayBadge}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-3">
                        <div
                          className="w-28 h-28 rounded-full border flex items-center justify-center relative"
                          style={{
                            borderColor: hexToRgba(foilGold, 0.5),
                            backgroundColor: hexToRgba(accent, 0.06),
                          }}
                        >
                          <div
                            aria-hidden="true"
                            className="absolute inset-1.5 rounded-full border border-dashed"
                            style={{ borderColor: hexToRgba(foilGold, 0.35) }}
                          />
                          <Heart
                            className="w-10 h-10"
                            style={{
                              color: paperInkAccent,
                              fill: hexToRgba(accent, 0.2),
                            }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5 max-w-[230px]">
                      <p className="font-serif-card font-bold text-2xl text-[#241B16] leading-tight">
                        {config.occasionName}
                      </p>
                      <p
                        className="text-xs font-medium tracking-wide"
                        style={{ color: paperInkAccent }}
                      >
                        {formattedIst.dateLabel}
                      </p>
                      <p className="font-serif-card italic text-sm text-[#6B5D4F] pt-1 leading-relaxed">
                        Make a wish, hold it close, and enjoy every bright moment today.
                      </p>
                    </div>
                  </div>

                  <div className="w-full flex flex-col items-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setRibbonVisible((prev) => !prev)}
                      className="text-[11px] font-medium tracking-wide text-[#766656] hover:text-[#241B16] underline underline-offset-4 decoration-[#C8B89C] cursor-pointer transition-colors"
                    >
                      {ribbonVisible ? 'Tuck Away Ribbon' : 'Show Satin Ribbon'}
                    </button>
                  </div>
                </div>

                {/* RIGHT INSIDE PAGE: Printed Personal Letter */}
                <div className="stationery-paper relative flex-1 px-7 py-8 sm:px-11 sm:py-10 flex flex-col justify-between gap-7 text-left">
                  {/* Subtle inner hairline margin */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-3 sm:inset-4 border rounded-[2px]"
                    style={{ borderColor: hexToRgba(foilGold, 0.22) }}
                  />

                  <div className="relative space-y-5">
                    <div className="flex items-center justify-between gap-4">
                      <span
                        className="text-[11px] font-semibold tracking-[0.18em] uppercase"
                        style={{ color: paperInkAccent }}
                      >
                        {isGrandHour
                          ? `Grand Hour · ${formattedIst.grandWindowLabel}`
                          : `${config.occasionName} Keepsake`}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleToggleCard()}
                        className="text-xs font-medium text-[#756555] hover:text-[#241B16] underline underline-offset-4 decoration-[#C8B89C] cursor-pointer whitespace-nowrap"
                      >
                        Close Cover
                      </button>
                    </div>

                    <div className="space-y-3">
                      <h1
                        className="font-serif-card font-bold text-[#221914] text-balance leading-[1.1]"
                        style={{ fontSize: 'clamp(1.9rem, 3.6vw, 2.55rem)' }}
                      >
                        {config.introHeadline}
                      </h1>
                      <HairlineOrnament color={foilGold} />
                    </div>

                    {/* Letter Body */}
                    <div className="space-y-3.5 pt-1">
                      <p
                        className="font-serif-card italic font-semibold text-xl sm:text-[22px] leading-snug"
                        style={{ color: paperInkAccent }}
                      >
                        {config.cardGreetingTitle}
                      </p>

                      <div className="space-y-3 font-serif-card text-[17.5px] sm:text-[18.5px] text-[#312721] leading-[1.68] max-w-[58ch]">
                        {messageParagraphs.map((para, idx) => (
                          <p
                            key={idx}
                            className={
                              idx === messageParagraphs.length - 1 &&
                              messageParagraphs.length > 1
                                ? 'font-semibold text-[#1E1612]'
                                : undefined
                            }
                          >
                            {para}
                          </p>
                        ))}
                      </div>

                      <p
                        className="font-serif-card italic font-semibold text-lg sm:text-xl pt-2"
                        style={{ color: paperInkAccent }}
                      >
                        {config.cardSignOff}
                      </p>
                    </div>
                  </div>

                  {/* Stationery Index Note Tabs (Clean underlined text, zero pills) */}
                  <div className="relative pt-5 border-t border-[#E1D6C1] space-y-2.5">
                    <div className="flex flex-wrap items-center gap-5">
                      {celebrationPillars.map((pillar, index) => {
                        const active = pillar.id === activePillarId;
                        return (
                          <button
                            key={pillar.id}
                            type="button"
                            onClick={() => void handleSelectPillar(pillar.id, index)}
                            className={`text-xs font-semibold tracking-wide pb-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'text-[#231B16]'
                                : 'border-transparent text-[#857564] hover:text-[#3A2E26]'
                            }`}
                            style={
                              active
                                ? { borderColor: paperInkAccent, color: paperInkAccent }
                                : undefined
                            }
                          >
                            {pillar.label}
                          </button>
                        );
                      })}
                    </div>
                    <p className="font-serif-card italic text-[16px] text-[#55473B] leading-relaxed">
                      {activePillar.blessing}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Quiet Tabletop Controls Below the Physical Card */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handlePlayTuneClick}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold shadow-md transition-transform active:scale-[0.98] hover:brightness-110 cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: accent, color: contrastOnAccent }}
          >
            {playingTune ? <Volume2 className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{playingTune ? 'Playing Tune…' : 'Play Tune'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleLaunchFireworks()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 hover:bg-white/18 border border-white/20 text-xs sm:text-sm font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-[#FBBF24]" />
            <span>Launch Fireworks</span>
          </button>

          {isGrandHour && (
            <button
              type="button"
              onClick={() => setFireworksAuto((prev) => !prev)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                fireworksAuto
                  ? 'bg-emerald-600/90 border-emerald-400/50 text-white'
                  : 'bg-white/10 hover:bg-white/18 border-white/20 text-white/90'
              }`}
            >
              <span>{fireworksAuto ? 'Show: On' : 'Show: Off'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onReplayMinigames}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 hover:bg-white/18 border border-white/20 text-xs sm:text-sm font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Replay Minigames</span>
          </button>
        </div>
      </div>
    </div>
  );
}
