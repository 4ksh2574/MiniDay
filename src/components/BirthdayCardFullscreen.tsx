import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  BookOpen,
  Cake,
  Compass,
  Heart,
  Music,
  Sparkles,
  Star,
} from 'lucide-react';
import { GlassCard } from '@/components/liquid-glass';
import { clockAudio } from '../audio/clockAudio';
import { GrandFireworks } from './GrandFireworks';

interface BirthdayCardFullscreenProps {
  isGrandHour: boolean;
  soundEnabled: boolean;
  onUnlockAudio: () => Promise<boolean>;
  onReplaySong: () => void;
  onReplayMinigames: () => void;
}

const BUNTING_COLORS = [
  '#EF4444',
  '#FBBF24',
  '#FB7185',
  '#F8FAFC',
  '#34D399',
  '#FCA5A5',
];

// Vibrant celebratory ribbon colours that bend along the Liquid Glass card rims
const RIBBON_COLOURS = [
  '#ef4444',
  '#ff6b3d',
  '#ffd60a',
  '#ff375f',
  '#30d158',
  '#bf5af2',
];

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
}: {
  shift: number;
  seconds: number;
  reverse?: boolean;
}) {
  const pills = [...RIBBON_COLOURS, ...RIBBON_COLOURS].map(
    (_, i) => RIBBON_COLOURS[(i + shift) % RIBBON_COLOURS.length],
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

const CELEBRATION_PILLARS = [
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
  {
    id: 'dreams',
    label: 'Big Dreams',
    blessing:
      'Celebrating you on December 14—may every chapter ahead bring magic, laughter, and everything you wish for!',
  },
];

function CelebrationCrestIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M18 3L31 8.5V17.5C31 25.2 25.4 30.8 18 33C10.6 30.8 5 25.2 5 17.5V8.5L18 3Z"
        fill="rgba(239, 68, 68, 0.16)"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M18 11.5C16.2 9.4 12.6 9.8 11.5 12.6C10.5 15.2 12.6 18.6 18 22.8C23.4 18.6 25.5 15.2 24.5 12.6C23.4 9.8 19.8 9.4 18 11.5Z"
        fill="#EF4444"
        stroke="#FCA5A5"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BirthdayCardFullscreen({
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
  const tuneTimerRef = useRef<number | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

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

  const activePillar =
    CELEBRATION_PILLARS.find((p) => p.id === activePillarId) ??
    CELEBRATION_PILLARS[0];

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

      {/* Animated Swaying Red & Gold Celebration Bunting */}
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
            stroke="rgba(254, 226, 226, 0.55)"
            strokeWidth="2.5"
          />
          {Array.from({ length: 16 }, (_, i) => {
            const x = 35 + i * 74;
            const yOffset = Math.sin((i / 15) * Math.PI) * 10 + 10;
            const color = BUNTING_COLORS[i % BUNTING_COLORS.length];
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
          <MarqueeRow shift={0} seconds={40} />
          <MarqueeRow shift={3} seconds={48} reverse />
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
              className="animate-twinkle absolute bottom-6 right-6 w-4 h-4 text-[#F87171] fill-[#F87171]"
              style={{ animationDelay: '0.9s' }}
            />

            <div className="relative z-10 flex flex-col items-center gap-5 py-2">
              {/* Twin Cake + Celebration Crest Seal */}
              <div className="flex items-center justify-center gap-3">
                <div className="animate-gentle-float w-17 h-17 rounded-full bg-white/10 border border-white/25 flex items-center justify-center text-[#FBBF24] shadow-sm">
                  <Cake className="w-8 h-8" />
                </div>
                <div
                  className="animate-gentle-float w-17 h-17 rounded-full bg-[#EF4444]/18 border border-[#FCA5A5]/45 flex flex-col items-center justify-center text-[#FECACA] shadow-sm"
                  style={{ animationDelay: '0.4s' }}
                >
                  <CelebrationCrestIcon className="w-7 h-7" />
                  <span className="text-[9px] font-bold tracking-wider mt-0.5 text-white">
                    DEC 14
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs sm:text-sm font-semibold text-[#FCA5A5]">
                  {isGrandHour
                    ? 'Midnight Grand Celebration · 12:00 AM – 1:00 AM IST'
                    : 'December 14, 2026 · Special Edition'}
                </p>
                <h1
                  className="font-display font-bold tracking-tight text-white text-balance leading-[1.12]"
                  style={{ fontSize: 'clamp(2rem, 4.6vw, 3rem)' }}
                >
                  Happy Vaishnavi Day to You! 💓
                </h1>
                <p className="text-sm sm:text-base text-white/75 max-w-sm mx-auto leading-relaxed">
                  A special Liquid Glass keepsake celebration card crafted just
                  for today.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleToggleCard}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm sm:text-base font-semibold bg-[#EF4444] hover:bg-[#DC2626] text-white shadow-lg transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF4444]"
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>Open Birthday Card</span>
                </button>

                <button
                  type="button"
                  onClick={handlePlayTuneClick}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium bg-white/12 hover:bg-white/20 text-white border border-white/20 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Music className="w-4 h-4 shrink-0 text-[#FCA5A5]" />
                  <span>{playingTune ? 'Playing…' : 'Play Song'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleLaunchFireworks()}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium bg-[#F59E0B]/20 hover:bg-[#F59E0B]/30 text-[#FDE68A] border border-[#FBBF24]/35 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 shrink-0 text-[#FBBF24]" />
                  <span>Launch Fireworks</span>
                </button>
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
                  background:
                    'radial-gradient(circle at 30% 45%, rgba(239,68,68,0.22), transparent 68%)',
                }}
              />
            )}

            {/* Left Liquid Glass Card: Keepsake Date Medallion & Spotlight */}
            <GlassCard
              live
              backdrop="[data-glass-stage]"
              except="[data-glass-host]"
              tint={0.66}
              blur={4}
              className="w-full lg:w-80 shrink-0 p-6 sm:p-7 flex flex-col items-center justify-between gap-6 text-center"
            >
              <div className="w-full flex items-center justify-between text-xs font-semibold text-white/70">
                <span>DEC 14 · BIRTHDAY</span>
                <span className="tabular-nums text-[#FCA5A5]">2026</span>
              </div>

              <div className="space-y-4 py-2">
                <div className="mx-auto w-24 h-24 rounded-full bg-gradient-to-br from-[#EF4444]/25 via-[#F59E0B]/15 to-[#EC4899]/20 border border-white/25 flex items-center justify-center relative shadow-inner">
                  <Heart className="w-11 h-11 text-[#F87171] fill-[#EF4444]/35" />
                  <Sparkles className="w-4 h-4 text-[#FBBF24] absolute top-3 right-3 animate-twinkle" />
                </div>

                <div className="space-y-1">
                  <p className="font-display text-xl font-bold text-white">
                    Vaishnavi Day
                  </p>
                  <p className="text-xs sm:text-sm font-medium text-[#FCA5A5]">
                    December 14, 2026
                  </p>
                  <p className="text-xs text-white/70 leading-relaxed pt-1 max-w-[210px] mx-auto">
                    Make a wish, shine bright, and enjoy every magical moment
                    today.
                  </p>
                </div>
              </div>

              <div className="w-full flex flex-col items-center gap-3">
                <button
                  type="button"
                  onClick={handleToggleBeacon}
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 ${
                    beaconLit
                      ? 'bg-[#EF4444] hover:bg-[#DC2626] text-white border-[#F87171]/60 shadow-[0_8px_20px_-6px_rgba(239,68,68,0.55)]'
                      : 'bg-white/10 hover:bg-white/15 text-white/85 border-white/20'
                  }`}
                >
                  <Compass className="w-4 h-4 shrink-0" />
                  <span>
                    {beaconLit
                      ? 'Birthday Spotlight: On'
                      : 'Enable Spotlight'}
                  </span>
                </button>

                <div className="flex items-center gap-2 text-xs text-white/60">
                  <CelebrationCrestIcon className="w-4 h-4 text-[#F87171]" />
                  <span>Vaishnavi Edition</span>
                </div>
              </div>
            </GlassCard>

            {/* Right Liquid Glass Card: Birthday Letter, Wishes & Controls */}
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
                  <span className="text-xs sm:text-sm font-semibold text-[#FCA5A5] inline-flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 shrink-0 text-[#FBBF24]" />
                    <span>
                      {isGrandHour
                        ? 'Grand Midnight Hour · 12 AM – 1 AM IST'
                        : 'Birthday Celebration Card'}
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
                  Happy Vaishnavi Day to You! 💓
                </h1>

                {/* Heartfelt Birthday Greeting Letter */}
                <div className="rounded-2xl bg-white/[0.06] border border-white/12 p-5 sm:p-6 space-y-3">
                  <p className="font-display text-base sm:text-lg font-semibold text-[#FCA5A5]">
                    Happyyyy Birthdayyyyy Vaishnavi! 🎀✨
                  </p>
                  <div className="space-y-2.5 text-sm sm:text-[15px] text-white/85 leading-relaxed">
                    <p>
                      Wishing you a day filled with the biggest smiles, sweetest
                      surprises, endless laughter, and all the happiness you
                      deserve! May this new chapter bring you countless little
                      reasons to smile and beautiful memories to cherish.
                    </p>
                    <p>
                      Stay the adorable, wonderful person you are. Keep shining,
                      keep smiling, and never lose that little spark that makes
                      you you. 🥹💗
                    </p>
                    <p className="font-medium text-white">
                      Have the most magical birthday everrrr!!
                    </p>
                  </div>
                  <p className="font-display text-sm sm:text-base font-medium text-[#FBBF24] pt-1">
                    Lots of happiness, today and always! 🌷cutie
                  </p>
                </div>

                {/* Interactive Celebration Wishes */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {CELEBRATION_PILLARS.map((pillar, index) => {
                      const active = pillar.id === activePillarId;
                      return (
                        <button
                          key={pillar.id}
                          type="button"
                          onClick={() => void handleSelectPillar(pillar.id, index)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-[#EF4444] text-white'
                              : 'bg-white/10 hover:bg-white/18 text-white/80'
                          }`}
                        >
                          <Star className="w-3 h-3 shrink-0" />
                          <span>{pillar.label}</span>
                        </button>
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
                <button
                  type="button"
                  onClick={handlePlayTuneClick}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#EF4444] hover:bg-[#DC2626] text-white transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF4444]"
                >
                  <Music className="w-4 h-4 shrink-0" />
                  <span>
                    {playingTune ? 'Playing Birthday Tune…' : 'Play Birthday Tune'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleLaunchFireworks()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-[#F59E0B]/20 hover:bg-[#F59E0B]/30 text-[#FDE68A] border border-[#FBBF24]/35 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 shrink-0 text-[#FBBF24]" />
                  <span>Launch Fireworks</span>
                </button>

                {isGrandHour && (
                  <button
                    type="button"
                    onClick={() => setFireworksAuto((prev) => !prev)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium border transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      fireworksAuto
                        ? 'bg-white/20 text-white border-white/35'
                        : 'bg-white/8 text-white/70 border-white/15 hover:bg-white/15'
                    }`}
                  >
                    <span>
                      {fireworksAuto ? 'Fireworks Show: On' : 'Fireworks Show: Off'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onReplayMinigames}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-white/10 hover:bg-white/18 text-white/90 border border-white/15 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Heart className="w-4 h-4 shrink-0 text-[#F87171]" />
                  <span>Replay Minigames</span>
                </button>
              </div>
            </GlassCard>
          </div>
        )}
      </div>
    </div>
  );
}
