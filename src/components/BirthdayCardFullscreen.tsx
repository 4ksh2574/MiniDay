import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Cake,
  Compass,
  Heart,
  Music,
  Sparkles,
  Star,
} from 'lucide-react';
import { clockAudio } from '../audio/clockAudio';
import { GrandFireworks } from './GrandFireworks';

interface BirthdayCardFullscreenProps {
  portraitSrc: string;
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

const MISSIONJEET_PILLARS = [
  {
    id: 'curiosity',
    label: 'Curiosity',
    blessing:
      'Every big breakthrough starts with a fearless question—keep exploring new horizons and shining brightly!',
  },
  {
    id: 'momentum',
    label: 'Momentum',
    blessing:
      'Step by step, every small spark builds unstoppable momentum toward your brightest dreams and happiest days.',
  },
  {
    id: 'jeet',
    label: 'Victory · JEET',
    blessing:
      'Celebrating you on December 14 with MissionJEET cheer—may every chapter ahead bring triumph, joy, and smiles!',
  },
];

function MissionJeetShieldIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M18 3L31 8.5V17.5C31 25.2 25.4 30.8 18 33C10.6 30.8 5 25.2 5 17.5V8.5L18 3Z"
        fill="rgba(220, 38, 38, 0.12)"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M11.5 22L16.5 14.5L20 18.5L25 11.5"
        stroke="#D97706"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M21.5 11.5H25V15"
        stroke="#D97706"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BirthdayCardFullscreen({
  portraitSrc,
  isGrandHour,
  soundEnabled,
  onUnlockAudio,
  onReplaySong,
  onReplayMinigames,
}: BirthdayCardFullscreenProps) {
  const [cardOpen, setCardOpen] = useState(false);
  const [photoError, setPhotoError] = useState(false);
  const [activePillarId, setActivePillarId] = useState<string>('curiosity');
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
    MISSIONJEET_PILLARS.find((p) => p.id === activePillarId) ??
    MISSIONJEET_PILLARS[0];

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
        className="fixed top-0 inset-x-0 z-20 pointer-events-none flex justify-center overflow-hidden"
      >
        <svg
          viewBox="0 0 1200 72"
          className="w-full max-w-6xl h-14 sm:h-16 animate-bunting"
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

      {/* MissionJEET Celebration Card (Cover <-> Open Keepsake Spread) */}
      {!cardOpen ? (
        <div
          key="card-cover"
          className="animate-card-enter my-auto shrink-0 w-full max-w-xl rounded-[32px] bg-[#FFFBFB]/98 text-[#0F172A] border-2 border-[#FECACA] shadow-[0_28px_70px_-14px_rgba(20,6,10,0.8)] p-8 sm:p-12 text-center relative overflow-hidden"
        >
          {/* Decorative inner border */}
          <div
            aria-hidden="true"
            className="absolute inset-3.5 rounded-[22px] border border-dashed border-[#FCA5A5] pointer-events-none"
          />

          {/* Twinkling Corner Stars */}
          <Star
            aria-hidden="true"
            className="animate-twinkle absolute top-7 left-7 w-4 h-4 text-[#F59E0B] fill-[#F59E0B]"
          />
          <Star
            aria-hidden="true"
            className="animate-twinkle absolute bottom-7 right-7 w-4 h-4 text-[#DC2626] fill-[#DC2626]"
            style={{ animationDelay: '0.9s' }}
          />

          <div className="relative z-10 flex flex-col items-center gap-5 py-2">
            {/* Twin Cake + MissionJEET Crest Seal */}
            <div className="flex items-center justify-center gap-3">
              <div className="animate-gentle-float w-18 h-18 rounded-full bg-[#FFF7ED] border-2 border-[#FDE68A] flex items-center justify-center text-[#D97706] shadow-sm">
                <Cake className="w-8 h-8" />
              </div>
              <div
                className="animate-gentle-float w-18 h-18 rounded-full bg-[#FEF2F2] border-2 border-[#FCA5A5] flex flex-col items-center justify-center text-[#DC2626] shadow-sm"
                style={{ animationDelay: '0.4s' }}
              >
                <MissionJeetShieldIcon className="w-7 h-7" />
                <span className="text-[9px] font-bold tracking-wider mt-0.5 text-[#0F172A]">
                  JEET
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs sm:text-sm font-semibold text-[#DC2626]">
                {isGrandHour
                  ? 'MissionJEET Grand Celebration · 12:00 AM – 1:00 AM IST'
                  : 'December 14, 2026 · MissionJEET Edition'}
              </p>
              <h1
                className="font-display font-bold tracking-tight text-[#0F172A] text-balance leading-[1.12]"
                style={{ fontSize: 'clamp(2rem, 4.6vw, 3rem)' }}
              >
                Happy Vaishnavi 🎐 Day to You! 💓
              </h1>
              <p className="text-sm sm:text-base text-[#475569] max-w-sm mx-auto leading-relaxed">
                A special MissionJEET keepsake celebration card crafted for
                today.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleToggleCard}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm sm:text-base font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white shadow-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DC2626]"
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>Open Birthday Card</span>
              </button>

              <button
                type="button"
                onClick={handlePlayTuneClick}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium bg-[#FEE2E2] hover:bg-[#FECACA] text-[#B91C1C] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Music className="w-4 h-4 shrink-0" />
                <span>{playingTune ? 'Playing…' : 'Play Song'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleLaunchFireworks()}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Launch Fireworks</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          key="card-inside"
          className={`animate-card-enter my-auto shrink-0 w-full max-w-5xl rounded-[32px] bg-[#FFFBFB]/98 text-[#0F172A] border-2 overflow-hidden relative transition-shadow duration-500 ${
            beaconLit
              ? 'border-[#EF4444] shadow-[0_0_55px_-6px_rgba(220,38,38,0.48),0_28px_70px_-14px_rgba(20,6,10,0.8)]'
              : 'border-[#CBD5E1] shadow-[0_28px_70px_-14px_rgba(20,6,10,0.8)]'
          }`}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Left Keepsake Portrait Polaroid & MissionJEET Spotlight */}
            <div
              className={`lg:col-span-5 p-6 sm:p-8 flex flex-col items-center justify-center gap-5 border-b lg:border-b-0 lg:border-r border-[#F5D0D0] relative transition-colors duration-500 ${
                beaconLit ? 'bg-[#FEF2F2]' : 'bg-[#F8FAFC]'
              }`}
            >
              {beaconLit && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(239,68,68,0.16),transparent_70%)] pointer-events-none"
                />
              )}

              {/* Keepsake Polaroid Frame */}
              <div className="relative z-10 w-full max-w-[260px] bg-white p-3 pb-5 rounded-2xl shadow-[0_14px_30px_-10px_rgba(15,23,42,0.2)] border border-[#FECACA] -rotate-1">
                <span
                  aria-hidden="true"
                  className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-16 h-5 bg-[#EF4444]/75 rounded-sm rotate-1"
                />

                <div className="aspect-[3/4] w-full rounded-xl overflow-hidden bg-[#FEE2E2]">
                  {!photoError ? (
                    <img
                      src={portraitSrc}
                      alt="Birthday portrait"
                      referrerPolicy="no-referrer"
                      onError={() => setPhotoError(true)}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#DC2626]">
                      <Heart className="w-12 h-12" />
                    </div>
                  )}
                </div>

                <p className="font-display text-center text-xs sm:text-sm font-medium text-[#B91C1C] mt-3">
                  December 14, 2026 · MissionJEET
                </p>
              </div>

              {/* Interactive MissionJEET Victory Spotlight Toggle */}
              <button
                type="button"
                onClick={handleToggleBeacon}
                className={`relative z-10 inline-flex items-center gap-2.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 ${
                  beaconLit
                    ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white border-[#B91C1C] shadow-[0_8px_20px_-6px_rgba(220,38,38,0.5)]'
                    : 'bg-white hover:bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                }`}
              >
                <Compass className="w-4 h-4 shrink-0" />
                <span>
                  {beaconLit
                    ? 'MissionJEET Spotlight: On'
                    : 'Enable Spotlight'}
                </span>
              </button>

              {/* Keepsake Postmark Stamp */}
              <div className="relative z-10 flex items-center gap-2.5 text-xs text-[#475569]">
                <MissionJeetShieldIcon className="w-4 h-4 text-[#DC2626]" />
                <span className="font-mono-tabular tracking-wider">
                  DEC 14 · MISSIONJEET
                </span>
                <span aria-hidden="true">·</span>
                <span>EdTech Edition</span>
              </div>
            </div>

            {/* Right Greeting Letter & MissionJEET Interactive Pillars */}
            <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-between gap-6 bg-white">
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs sm:text-sm font-semibold text-[#DC2626] inline-flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 shrink-0 text-[#F59E0B]" />
                    <span>
                      {isGrandHour
                        ? 'Grand Midnight Hour · 12 AM – 1 AM IST'
                        : 'MissionJEET Celebration Card'}
                    </span>
                  </span>

                  <button
                    type="button"
                    onClick={handleToggleCard}
                    className="text-xs font-medium text-[#64748B] hover:text-[#0F172A] underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Close Cover
                  </button>
                </div>

                <h1
                  className="font-display font-bold tracking-tight text-[#0F172A] text-balance leading-[1.12]"
                  style={{ fontSize: 'clamp(1.85rem, 3.8vw, 2.75rem)' }}
                >
                  Happy Vaishnavi 🎐 Day to You! 💓
                </h1>

                {/* Heartfelt Birthday Greeting Letter */}
                <div className="rounded-2xl bg-[#FFFDFD] border border-[#F1E0E0] p-5 sm:p-6 space-y-3">
                  <p className="font-display text-base sm:text-lg font-semibold text-[#DC2626]">
                    Happyyyy Birthdayyyyy Vaishnavi!🎐 🎀✨
                  </p>
                  <div className="space-y-2.5 text-sm sm:text-[15px] text-[#334155] leading-relaxed">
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
                    <p className="font-medium text-[#0F172A]">
                      Have the most magical birthday everrrr!!
                    </p>
                  </div>
                  <p className="font-display text-sm sm:text-base font-medium text-[#D97706] pt-1">
                    Lots of happiness, today and always! 🌷cutie
                  </p>
                </div>

                {/* MissionJEET Interactive Celebration Pillars */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {MISSIONJEET_PILLARS.map((pillar, index) => {
                      const active = pillar.id === activePillarId;
                      return (
                        <button
                          key={pillar.id}
                          type="button"
                          onClick={() => void handleSelectPillar(pillar.id, index)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-[#DC2626] text-white'
                              : 'bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C]'
                          }`}
                        >
                          <Star className="w-3 h-3 shrink-0" />
                          <span>{pillar.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                    {activePillar.blessing}
                  </p>
                </div>
              </div>

              {/* Action Bar */}
              <div className="pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handlePlayTuneClick}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DC2626]"
                >
                  <Music className="w-4 h-4 shrink-0" />
                  <span>
                    {playingTune ? 'Playing Birthday Tune…' : 'Play Birthday Tune'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleLaunchFireworks()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Launch Fireworks</span>
                </button>

                {isGrandHour && (
                  <button
                    type="button"
                    onClick={() => setFireworksAuto((prev) => !prev)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium border transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                      fireworksAuto
                        ? 'bg-[#0F172A] text-white border-[#0F172A]'
                        : 'bg-white text-[#334155] border-[#CBD5E1] hover:bg-[#F8FAFC]'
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
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Heart className="w-4 h-4 shrink-0 text-[#DC2626]" />
                  <span>Replay Minigames</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
