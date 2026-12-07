import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Cake,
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
  '#FF9BB0',
  '#C49BFF',
  '#FFE08A',
  '#FFF2E6',
  '#B8E3D0',
  '#FFB899',
];

const BTS_CHARMS = [
  {
    id: 'magic-shop',
    label: 'Magic Shop',
    blessing:
      'Welcome to your Magic Shop—whenever you need a little warmth, remember you are deeply loved and never walking alone. 💜',
  },
  {
    id: 'mikrokosmos',
    label: 'Mikrokosmos',
    blessing:
      'You shine brighter than a whole galaxy of tiny stars—keep lighting up your own little universe, Mini! ✨',
  },
  {
    id: 'borahae',
    label: '보라해 · Borahae',
    blessing:
      'Purple is the last color of the rainbow—it means cherishing you today, on December 8, and for a long, long time. 💜',
  },
];

function BtsCrestIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 32"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      {/* Stylized twin BTS / ARMY trapezoidal doors */}
      <polygon points="8,4 18,9 18,23 8,28" />
      <polygon points="32,4 22,9 22,23 32,28" />
    </svg>
  );
}

function ArmyBombIcon({ lit }: { lit: boolean }) {
  return (
    <svg
      viewBox="0 0 36 44"
      className="w-5 h-6 shrink-0"
      aria-hidden="true"
    >
      {/* Glowing globe */}
      <circle
        cx="18"
        cy="15"
        r="11"
        fill={lit ? '#C89BFF' : '#EADCEB'}
        stroke={lit ? '#7C4DFF' : '#8B6D8E'}
        strokeWidth="2"
      />
      {lit && (
        <circle cx="14.5" cy="11.5" r="3" fill="rgba(255,255,255,0.75)" />
      )}
      {/* Collar & handle */}
      <rect
        x="14"
        y="25"
        width="8"
        height="4"
        rx="1.5"
        fill={lit ? '#6D3FC7' : '#8B6D8E'}
      />
      <rect
        x="15.5"
        y="29"
        width="5"
        height="11"
        rx="2.5"
        fill="#36222C"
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
  const [activeCharmId, setActiveCharmId] = useState<string>('magic-shop');
  const [armyBombLit, setArmyBombLit] = useState(true);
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

  const handleSelectCharm = async (id: string, index: number) => {
    setActiveCharmId(id);
    if (soundEnabled) {
      const ok = await onUnlockAudio();
      if (ok) {
        clockAudio.playHeartTap(index + 4, 8, 0.75);
      }
    }
  };

  const handleToggleArmyBomb = async () => {
    const next = !armyBombLit;
    setArmyBombLit(next);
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

  const activeCharm =
    BTS_CHARMS.find((c) => c.id === activeCharmId) ?? BTS_CHARMS[0];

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
      {/* Animated Swaying Pastel & Borahae Birthday Bunting */}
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
            stroke="rgba(255, 240, 232, 0.58)"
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

      {/* Cute Full-Screen Greeting Card (Cover <-> Open Keepsake Spread) */}
      {!cardOpen ? (
        <div
          key="card-cover"
          className="animate-card-enter my-auto shrink-0 w-full max-w-xl rounded-[32px] bg-[#FFF8F3]/96 text-[#36222C] border-2 border-[#E9CCE8] shadow-[0_28px_70px_-14px_rgba(24,8,18,0.75)] p-8 sm:p-12 text-center relative overflow-hidden"
        >
          {/* Decorative inner stitched border */}
          <div
            aria-hidden="true"
            className="absolute inset-3.5 rounded-[22px] border border-dashed border-[#D9B8E6] pointer-events-none"
          />

          {/* Twinkling Corner Stars */}
          <Star
            aria-hidden="true"
            className="animate-twinkle absolute top-7 left-7 w-4 h-4 text-[#F2B84B] fill-[#F2B84B]"
          />
          <Star
            aria-hidden="true"
            className="animate-twinkle absolute bottom-7 right-7 w-4 h-4 text-[#B784F2] fill-[#B784F2]"
            style={{ animationDelay: '0.9s' }}
          />

          <div className="relative z-10 flex flex-col items-center gap-5 py-2">
            {/* Twin Cake + BTS Borahae Crest Seal */}
            <div className="flex items-center justify-center gap-3">
              <div className="animate-gentle-float w-18 h-18 rounded-full bg-[#FFEAF0] border-2 border-[#F5B9C9] flex items-center justify-center text-[#D94E67] shadow-sm">
                <Cake className="w-8 h-8" />
              </div>
              <div
                className="animate-gentle-float w-18 h-18 rounded-full bg-[#F3E9FF] border-2 border-[#D2B4FC] flex flex-col items-center justify-center text-[#7A44C4] shadow-sm"
                style={{ animationDelay: '0.4s' }}
              >
                <BtsCrestIcon className="w-7 h-6" />
                <span className="text-[10px] font-bold tracking-wider mt-0.5">
                  ARMY
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs sm:text-sm font-medium text-[#7A44C4]">
                {isGrandHour
                  ? 'Grand Midnight Celebration · 12:00 AM – 1:00 AM IST 💜✨'
                  : 'December 8, 2026 · 보라해 💜 Edition'}
              </p>
              <h1
                className="font-display font-bold tracking-tight text-[#36222C] text-balance leading-[1.12]"
                style={{ fontSize: 'clamp(2rem, 4.6vw, 3rem)' }}
              >
                Happy Mini 🎐 Day to You! 💓
              </h1>
              <p className="text-sm sm:text-base text-[#6A4A58] max-w-sm mx-auto leading-relaxed">
                A special little keepsake card from your Magic Shop—made just
                for today.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleToggleCard}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm sm:text-base font-semibold bg-[#D94E67] hover:bg-[#C64058] text-white shadow-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E67]"
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>Open Birthday Card</span>
              </button>

              <button
                type="button"
                onClick={handlePlayTuneClick}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium bg-[#F3E9FF] hover:bg-[#E7D6FF] text-[#5B2EA6] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Music className="w-4 h-4 shrink-0" />
                <span>{playingTune ? 'Playing…' : 'Play Song'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleLaunchFireworks()}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium bg-[#FFF3D1] hover:bg-[#FFE8AD] text-[#784A12] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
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
          className={`animate-card-enter my-auto shrink-0 w-full max-w-5xl rounded-[32px] bg-[#FFF8F3]/96 text-[#36222C] border-2 overflow-hidden relative transition-shadow duration-500 ${
            armyBombLit
              ? 'border-[#C9A3FF] shadow-[0_0_55px_-6px_rgba(166,118,255,0.55),0_28px_70px_-14px_rgba(24,8,18,0.75)]'
              : 'border-[#F3D2DC] shadow-[0_28px_70px_-14px_rgba(24,8,18,0.75)]'
          }`}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Left Keepsake Portrait, Polaroid & Interactive ARMY Bomb Lightstick */}
            <div
              className={`lg:col-span-5 p-6 sm:p-8 flex flex-col items-center justify-center gap-5 border-b lg:border-b-0 lg:border-r border-[#EBD8EC] relative transition-colors duration-500 ${
                armyBombLit ? 'bg-[#F5EDFF]' : 'bg-[#FCEEF3]'
              }`}
            >
              {/* Soft Purple Ocean Glow when ARMY Bomb is lit */}
              {armyBombLit && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(182,135,255,0.22),transparent_70%)] pointer-events-none"
                />
              )}

              {/* Cute Polaroid Frame */}
              <div className="relative z-10 w-full max-w-[260px] bg-white p-3 pb-5 rounded-2xl shadow-[0_14px_30px_-10px_rgba(78,42,58,0.22)] border border-[#EBDCF2] -rotate-1">
                <span
                  aria-hidden="true"
                  className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-16 h-5 bg-[#C49BFF]/75 rounded-sm rotate-1"
                />

                <div className="aspect-[3/4] w-full rounded-xl overflow-hidden bg-[#F7E5EC]">
                  {!photoError ? (
                    <img
                      src={portraitSrc}
                      alt="Birthday portrait"
                      referrerPolicy="no-referrer"
                      onError={() => setPhotoError(true)}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#D94E67]">
                      <Heart className="w-12 h-12" />
                    </div>
                  )}
                </div>

                <p className="font-display text-center text-xs sm:text-sm font-medium text-[#6C468A] mt-3">
                  December 8, 2026 · 보라해 💜
                </p>
              </div>

              {/* Interactive ARMY Bomb Purple Ocean Switch */}
              <button
                type="button"
                onClick={handleToggleArmyBomb}
                className={`relative z-10 inline-flex items-center gap-2.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 ${
                  armyBombLit
                    ? 'bg-[#6F3CC4] hover:bg-[#5F31AD] text-white border-[#5A2DA6] shadow-[0_8px_20px_-6px_rgba(111,60,196,0.55)]'
                    : 'bg-white hover:bg-[#F7F0FF] text-[#5C3A7A] border-[#D9C5EC]'
                }`}
              >
                <ArmyBombIcon lit={armyBombLit} />
                <span>
                  {armyBombLit ? 'ARMY Purple Ocean: Lit 💜' : 'Light ARMY Bomb'}
                </span>
              </button>

              {/* Keepsake Postmark Stamp */}
              <div className="relative z-10 flex items-center gap-2.5 text-xs text-[#734D8E]">
                <BtsCrestIcon className="w-4 h-3.5 text-[#7A44C4]" />
                <span className="font-mono-tabular tracking-wider">
                  DEC 08 · 7 STARS
                </span>
                <span aria-hidden="true">·</span>
                <span>Sagittarius ARMY</span>
              </div>
            </div>

            {/* Right Greeting Letter & BTS Interactive Charms Page */}
            <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs sm:text-sm font-medium text-[#7A44C4] inline-flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>
                      {isGrandHour
                        ? 'Grand Midnight Hour · 12 AM – 1 AM IST'
                        : 'Magic Shop Birthday Card'}
                    </span>
                  </span>

                  <button
                    type="button"
                    onClick={handleToggleCard}
                    className="text-xs font-medium text-[#755A68] hover:text-[#36222C] underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Close Cover
                  </button>
                </div>

                <h1
                  className="font-display font-bold tracking-tight text-[#36222C] text-balance leading-[1.12]"
                  style={{ fontSize: 'clamp(1.85rem, 3.8vw, 2.75rem)' }}
                >
                  Happy Mini 🎐 Day to You! 💓
                </h1>

                {/* Heartfelt Birthday Greeting Letter */}
                <div className="rounded-2xl bg-[#FFFDFB] border border-[#EADAEF] p-5 sm:p-6 space-y-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                  <p className="font-display text-base sm:text-lg font-semibold text-[#D94E67]">
                    Happyyyy Birthdayyyyy Mini!🎐 🎀✨
                  </p>
                  <div className="space-y-2.5 text-sm sm:text-[15px] text-[#4A313C] leading-relaxed">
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
                    <p className="font-medium text-[#36222C]">
                      Have the most magical birthday everrrr!!
                    </p>
                  </div>
                  <p className="font-display text-sm sm:text-base font-medium text-[#8C5B6E] pt-1">
                    Lots of happiness, today and always! 🌷cutie
                  </p>
                </div>

                {/* BTS Inspired Interactive Charms */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {BTS_CHARMS.map((charm, index) => {
                      const active = charm.id === activeCharmId;
                      return (
                        <button
                          key={charm.id}
                          type="button"
                          onClick={() => void handleSelectCharm(charm.id, index)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-[#7A44C4] text-white'
                              : 'bg-[#F3E9FF] hover:bg-[#E7D6FF] text-[#5B2EA6]'
                          }`}
                        >
                          <Star className="w-3 h-3 shrink-0" />
                          <span>{charm.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs sm:text-sm text-[#5B3D6B] leading-relaxed">
                    {activeCharm.blessing}
                  </p>
                </div>
              </div>

              {/* Action Bar */}
              <div className="pt-4 border-t border-[#EFE0E6] flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handlePlayTuneClick}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#D94E67] hover:bg-[#C64058] text-white transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E67]"
                >
                  <Music className="w-4 h-4 shrink-0" />
                  <span>
                    {playingTune ? 'Playing Birthday Tune…' : 'Play Birthday Tune'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleLaunchFireworks()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-[#FFF3D1] hover:bg-[#FFE8AD] text-[#784A12] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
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
                        ? 'bg-[#6F3CC4] text-white border-[#5A2DA6]'
                        : 'bg-white text-[#5C3A7A] border-[#D9C5EC] hover:bg-[#F7F0FF]'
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
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-[#F3E9FF] hover:bg-[#E7D6FF] text-[#5B2EA6] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Heart className="w-4 h-4 shrink-0 text-[#7A44C4]" />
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
