import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Mic01Icon, MicOff01Icon, WindPowerIcon } from '@hugeicons/core-free-icons';
import { GlassButton } from '@/components/liquid-glass';
import { clockAudio } from '../audio/clockAudio';
import {
  getContrastTextColor,
  getSoftAccentHex,
  mixHex,
  normalizeHexColor,
  type CelebrationConfig,
} from '../config/celebrationConfig';

interface CakeCandlesGameProps {
  config: CelebrationConfig;
  soundEnabled: boolean;
  onUnlockAudio: () => Promise<boolean>;
  onComplete: () => void;
}

interface CandleSpec {
  x: number;
  baseY: number;
  height: number;
  lean: number;
}

const CANDLES: CandleSpec[] = [
  { x: 118, baseY: 120, height: 50, lean: -2.2 },
  { x: 149, baseY: 126, height: 56, lean: -0.9 },
  { x: 180, baseY: 130, height: 61, lean: 0 },
  { x: 211, baseY: 126, height: 56, lean: 0.9 },
  { x: 242, baseY: 120, height: 50, lean: 2.2 },
];

interface PralineBit {
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  fill: string;
  hi?: string;
}

// Deterministic crushed butterscotch praline & roasted almond crunch skirt along the cake's lower cylinder
function buildPralineSkirt(): PralineBit[] {
  const palette = ['#8C4715', '#B9641D', '#D9822B', '#E9A952', '#6C330D', '#F4C97A', '#A15117'];
  const bits: PralineBit[] = [];
  for (let i = 0; i < 118; i++) {
    const t = ((i * 73) % 1000) / 1000;
    const x = 70 + t * 220;
    const edgeFade = Math.abs(t - 0.5) * 2; // 0 center .. 1 side
    // Follow the curved bottom ellipse of the cake cylinder
    const curveY = 222 + Math.sqrt(Math.max(0, 1 - edgeFade * edgeFade)) * 18;
    const rowSpread = (((i * 29) % 100) / 100) ** 1.35;
    const y = curveY - rowSpread * 34;
    const size = 4 + ((i * 19) % 5);
    bits.push({
      x,
      y,
      w: size * (0.85 + ((i * 11) % 4) * 0.12),
      h: size * (0.62 + ((i * 7) % 4) * 0.11),
      rot: ((i * 47) % 180) - 90,
      fill: palette[i % palette.length],
      hi: i % 3 === 0 ? 'rgba(255, 240, 200, 0.34)' : undefined,
    });
  }
  return bits;
}

// Deterministic glossy caramel drizzle flecks on top of the cake
const TOP_CRUNCH_CHIPS = [
  { x: 108, y: 128, r: 3.4, rot: 22, c: '#C66A1A' },
  { x: 132, y: 118, r: 2.9, rot: -15, c: '#E69F45' },
  { x: 162, y: 112, r: 3.2, rot: 40, c: '#9C4D14' },
  { x: 196, y: 115, r: 3.5, rot: -32, c: '#D88226' },
  { x: 228, y: 119, r: 3.1, rot: 14, c: '#F2C16A' },
  { x: 249, y: 129, r: 3.0, rot: -45, c: '#B45D18' },
  { x: 136, y: 134, r: 3.3, rot: 18, c: '#7D3B10' },
  { x: 165, y: 137, r: 2.7, rot: 60, c: '#EEBA62' },
  { x: 198, y: 136, r: 3.2, rot: -20, c: '#9F5014' },
  { x: 222, y: 133, r: 2.8, rot: 35, c: '#DF8E33' },
  { x: 180, y: 120, r: 2.5, rot: 12, c: '#FFE09E' },
];

// Cream rosettes piped along the top perimeter of the cake
const ROSETTE_POSITIONS = [
  { x: 86, y: 126, s: 0.9 },
  { x: 106, y: 112, s: 0.85 },
  { x: 136, y: 102, s: 0.84 },
  { x: 168, y: 98, s: 0.84 },
  { x: 198, y: 99, s: 0.84 },
  { x: 228, y: 104, s: 0.85 },
  { x: 256, y: 114, s: 0.86 },
  { x: 274, y: 126, s: 0.9 },
  { x: 96, y: 139, s: 0.95 },
  { x: 130, y: 147, s: 0.96 },
  { x: 165, y: 150, s: 0.98 },
  { x: 201, y: 149, s: 0.98 },
  { x: 235, y: 145, s: 0.96 },
  { x: 266, y: 137, s: 0.93 },
];

export function CakeCandlesGame({
  config,
  soundEnabled,
  onUnlockAudio,
  onComplete,
}: CakeCandlesGameProps) {
  const accent = normalizeHexColor(config.accentColor, '#EF4444');
  const softAccent = getSoftAccentHex(accent);
  const contrastOnAccent = getContrastTextColor(accent);
  const pralineSkirt = useMemo(() => buildPralineSkirt(), []);

  // Warm bakery candle tints harmonizing with the butterscotch caramel cake
  const candleStyles = [
    { body: '#FFF6E5', stripe: '#D97706' },
    { body: '#FEF0C7', stripe: accent },
    { body: '#FFF9ED', stripe: '#B45309' },
    { body: '#FEF0C7', stripe: mixHex(accent, '#F59E0B', 0.45) },
    { body: '#FFF6E5', stripe: '#D97706' },
  ];

  const [litCandles, setLitCandles] = useState<boolean[]>([
    true,
    true,
    true,
    true,
    true,
  ]);
  const [micActive, setMicActive] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micAudioCtxRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number | null>(null);
  const lastBlowTimeRef = useRef(0);
  const completedRef = useRef(false);
  const completeTimerRef = useRef<number | null>(null);

  const stopMic = useCallback(() => {
    if (micRafRef.current) {
      window.cancelAnimationFrame(micRafRef.current);
      micRafRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (micAudioCtxRef.current) {
      void micAudioCtxRef.current.close().catch(() => undefined);
      micAudioCtxRef.current = null;
    }
    setMicActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopMic();
      if (completeTimerRef.current) window.clearTimeout(completeTimerRef.current);
    };
  }, [stopMic]);

  const extinguishNextOrSpecific = useCallback(
    async (index?: number) => {
      if (completedRef.current) return;

      if (soundEnabled) {
        await onUnlockAudio();
      }

      setLitCandles((prev) => {
        let targetIdx = index;
        if (targetIdx === undefined) {
          targetIdx = prev.findIndex((lit) => lit);
        }
        if (targetIdx === -1 || !prev[targetIdx]) return prev;

        const next = [...prev];
        next[targetIdx] = false;

        if (soundEnabled) {
          clockAudio.playCandleBlow(0.85);
        }

        const remaining = next.filter(Boolean).length;
        if (remaining === 0 && !completedRef.current) {
          completedRef.current = true;
          stopMic();
          completeTimerRef.current = window.setTimeout(() => {
            onComplete();
          }, 800);
        }

        return next;
      });
    },
    [soundEnabled, onUnlockAudio, stopMic, onComplete],
  );

  const handleToggleMic = async () => {
    if (micActive) {
      stopMic();
      return;
    }

    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone not supported — tap each candle flame instead!');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) {
        stopMic();
        setMicError('Audio input unavailable — tap each candle flame instead!');
        return;
      }

      const audioCtx = new AudioCtx();
      micAudioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      setMicActive(true);

      const detectBlow = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const val = (data[i] - 128) / 128;
          sum += val * val;
        }
        const rms = Math.sqrt(sum / data.length);
        const now = performance.now();

        if (rms > 0.085 && now - lastBlowTimeRef.current > 320) {
          lastBlowTimeRef.current = now;
          void extinguishNextOrSpecific();
        }

        micRafRef.current = window.requestAnimationFrame(detectBlow);
      };

      micRafRef.current = window.requestAnimationFrame(detectBlow);
    } catch {
      stopMic();
      setMicError('Mic permission declined — tap each candle flame instead!');
    }
  };

  const litCount = litCandles.filter(Boolean).length;
  const blownCount = litCandles.length - litCount;
  const glowRatio = litCount / litCandles.length;

  return (
    <section
      aria-label="Blow Out the Birthday Candles Minigame"
      className="relative z-20 w-full max-w-xl mx-auto px-5 flex flex-col items-center justify-center text-center animate-card-enter"
    >
      <div className="flex flex-col items-center gap-4">
        <div className="space-y-1.5">
          <p
            className="font-display text-xs sm:text-sm font-medium tracking-wide drop-shadow"
            style={{ color: softAccent }}
          >
            {config.occasionName} · Step 2 of 2
          </p>
          <h1
            className="font-display font-bold text-white text-balance leading-tight drop-shadow-[0_3px_14px_rgba(0,0,0,0.65)]"
            style={{ fontSize: 'clamp(1.9rem, 4.4vw, 2.75rem)' }}
          >
            Make a Wish &amp; Blow the Candles
          </h1>
          <p className="text-sm sm:text-base text-white/90 drop-shadow">
            {litCount === 0
              ? 'All wishes locked in — opening your Keepsake Card!'
              : 'Tap each glowing flame to blow it out (or blow into your mic)'}
          </p>
        </div>

        {/* Realistic Butterscotch Praline Caramel Cake */}
        <div className="relative w-full max-w-[360px] sm:max-w-[400px] pt-1">
          {/* Dynamic warm ambient candlelight halo above the cake */}
          <div
            aria-hidden="true"
            className="absolute top-0 left-1/2 -translate-x-1/2 w-72 h-40 rounded-full pointer-events-none transition-opacity duration-500"
            style={{
              background:
                'radial-gradient(ellipse 55% 48% at 50% 48%, rgba(255, 210, 110, 0.34) 0%, rgba(235, 135, 35, 0.14) 52%, transparent 78%)',
              opacity: glowRatio * 0.95,
            }}
          />

          <svg
            viewBox="0 0 360 300"
            className="w-full h-auto select-none outline-none [-webkit-tap-highlight-color:transparent]"
          >
            <defs>
              {/* Soft tabletop shadow */}
              <radialGradient id="bs-table-shadow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(0, 0, 0, 0.62)" />
                <stop offset="65%" stopColor="rgba(0, 0, 0, 0.24)" />
                <stop offset="100%" stopColor="rgba(0, 0, 0, 0)" />
              </radialGradient>

              {/* Porcelain pedestal plate shading */}
              <linearGradient id="bs-plate-rim" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#D7CEC2" />
                <stop offset="28%" stopColor="#FFFDF9" />
                <stop offset="60%" stopColor="#F5EFE6" />
                <stop offset="100%" stopColor="#BEB3A5" />
              </linearGradient>
              <linearGradient id="bs-plate-top" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#EAE2D6" />
              </linearGradient>
              <linearGradient id="bs-pedestal-stem" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#AEA396" />
                <stop offset="35%" stopColor="#FBF8F3" />
                <stop offset="70%" stopColor="#E4DBD0" />
                <stop offset="100%" stopColor="#9A8F82" />
              </linearGradient>

              {/* 3D cylindrical butterscotch cream frosting */}
              <linearGradient id="bs-frosting-side" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#C98A48" />
                <stop offset="14%" stopColor="#E8B876" />
                <stop offset="32%" stopColor="#FCE6B8" />
                <stop offset="48%" stopColor="#F7D89B" />
                <stop offset="74%" stopColor="#E2AA63" />
                <stop offset="92%" stopColor="#BA7A3A" />
                <stop offset="100%" stopColor="#8F5624" />
              </linearGradient>

              {/* Subtle vertical depth shade on cake cylinder */}
              <linearGradient id="bs-frosting-depth" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgba(120, 58, 12, 0.22)" />
                <stop offset="16%" stopColor="rgba(255, 248, 224, 0.14)" />
                <stop offset="55%" stopColor="rgba(255, 250, 235, 0.0)" />
                <stop offset="100%" stopColor="rgba(74, 34, 6, 0.34)" />
              </linearGradient>

              {/* Glossy melted butterscotch caramel glaze (top + drips) */}
              <radialGradient id="bs-caramel-top" cx="46%" cy="44%" r="58%">
                <stop offset="0%" stopColor="#F2A73B" />
                <stop offset="38%" stopColor="#D87518" />
                <stop offset="78%" stopColor="#9F480C" />
                <stop offset="100%" stopColor="#6D2C06" />
              </radialGradient>

              <linearGradient id="bs-drip-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#B85610" />
                <stop offset="52%" stopColor="#DF8322" />
                <stop offset="86%" stopColor="#F3AA40" />
                <stop offset="100%" stopColor="#9C450B" />
              </linearGradient>

              {/* Buttercream rosette swirl shading */}
              <radialGradient id="bs-rosette" cx="38%" cy="32%" r="68%">
                <stop offset="0%" stopColor="#FFFDF7" />
                <stop offset="52%" stopColor="#F9E3B8" />
                <stop offset="100%" stopColor="#C98A42" />
              </radialGradient>

              {/* Golden translucent butterscotch toffee shard */}
              <linearGradient id="bs-toffee-shard" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFE8A3" stopOpacity="0.95" />
                <stop offset="40%" stopColor="#E99124" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#8A3B08" stopOpacity="0.98" />
              </linearGradient>

              {/* Candlelight warm radial bloom */}
              <radialGradient id="bs-flame-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(255, 224, 130, 0.85)" />
                <stop offset="45%" stopColor="rgba(255, 168, 52, 0.34)" />
                <stop offset="100%" stopColor="rgba(255, 140, 20, 0)" />
              </radialGradient>

              {/* Soft reflection from lit candles onto the top caramel glaze */}
              <radialGradient id="bs-glaze-candlelight" cx="50%" cy="46%" r="52%">
                <stop offset="0%" stopColor="rgba(255, 232, 160, 0.5)" />
                <stop offset="65%" stopColor="rgba(255, 180, 68, 0.14)" />
                <stop offset="100%" stopColor="rgba(255, 160, 40, 0)" />
              </radialGradient>

              {/* Cake cylinder clip for horizontal buttercream ridges & praline skirt */}
              <clipPath id="bs-cylinder-clip">
                <path d="M68 128 L68 224 A112 24 0 0 0 292 224 L292 128 Z" />
              </clipPath>
            </defs>

            {/* 1. Ambient Tabletop Cast Shadow */}
            <ellipse cx="180" cy="276" rx="116" ry="16" fill="url(#bs-table-shadow)" />

            {/* 2. White Porcelain Cake Pedestal Stand */}
            {/* Foot base */}
            <ellipse cx="180" cy="271" rx="58" ry="10.5" fill="url(#bs-plate-rim)" />
            <ellipse cx="180" cy="268" rx="56" ry="9" fill="url(#bs-plate-top)" />
            {/* Turned stem */}
            <path
              d="M158 248 Q166 256 154 268 L206 268 Q194 256 202 248 Z"
              fill="url(#bs-pedestal-stem)"
            />
            <ellipse cx="180" cy="256" rx="22" ry="4" fill="#CFC6BA" opacity="0.55" />
            {/* Plate underside lip */}
            <ellipse cx="180" cy="242" rx="138" ry="22" fill="#BDB3A6" />
            {/* Plate upper rim */}
            <ellipse cx="180" cy="238" rx="138" ry="21.5" fill="url(#bs-plate-rim)" />
            <ellipse cx="180" cy="235" rx="131" ry="18.5" fill="url(#bs-plate-top)" />
            {/* Gold foil edge pin-stripe on porcelain plate */}
            <ellipse
              cx="180"
              cy="235"
              rx="126"
              ry="17"
              fill="none"
              stroke="rgba(196, 152, 74, 0.45)"
              strokeWidth="1.2"
            />

            {/* Soft contact shadow directly under the cake base */}
            <ellipse cx="180" cy="229" rx="115" ry="20" fill="rgba(58, 30, 8, 0.42)" />

            {/* 3. Main Butterscotch Cream Cake Cylinder */}
            <g clipPath="url(#bs-cylinder-clip)">
              <path
                d="M68 128 L68 224 A112 24 0 0 0 292 224 L292 128 Z"
                fill="url(#bs-frosting-side)"
              />

              {/* Subtle bakery spatula-smoothed horizontal buttercream ridges */}
              {[150, 162, 174, 186, 198, 210].map((ry, idx) => (
                <path
                  key={ry}
                  d={`M64 ${ry} Q180 ${ry + 18 + (idx % 2) * 2} 296 ${ry}`}
                  fill="none"
                  stroke={idx % 2 === 0 ? 'rgba(255, 248, 224, 0.22)' : 'rgba(130, 68, 18, 0.16)'}
                  strokeWidth="2.2"
                />
              ))}

              {/* Subtle exposed golden sponge crumb layer peeking slightly between cream bands */}
              <path
                d="M64 176 Q180 198 296 176"
                fill="none"
                stroke="rgba(198, 128, 42, 0.14)"
                strokeWidth="8"
              />

              {/* Crushed Butterscotch Praline & Roasted Almond Crunch Skirt */}
              {pralineSkirt.map((bit, i) => (
                <g key={i} transform={`translate(${bit.x}, ${bit.y}) rotate(${bit.rot})`}>
                  <rect
                    x={-bit.w / 2}
                    y={-bit.h / 2}
                    width={bit.w}
                    height={bit.h}
                    rx={bit.h * 0.28}
                    fill={bit.fill}
                  />
                  {bit.hi && (
                    <rect
                      x={-bit.w * 0.34}
                      y={-bit.h * 0.36}
                      width={bit.w * 0.58}
                      height={bit.h * 0.35}
                      rx={1}
                      fill={bit.hi}
                    />
                  )}
                </g>
              ))}

              {/* Cylindrical vertical shade overlay */}
              <path
                d="M68 128 L68 224 A112 24 0 0 0 292 224 L292 128 Z"
                fill="url(#bs-frosting-depth)"
              />
            </g>

            {/* 4. Top Butterscotch Cake Crown Base & Glossy Caramel Glaze Pool */}
            <ellipse cx="180" cy="128" rx="112" ry="26" fill="#E8BE82" />
            <ellipse cx="180" cy="127" rx="108" ry="23.5" fill="url(#bs-caramel-top)" />

            {/* Soft warm reflection from candles onto the glossy caramel top */}
            {litCount > 0 && (
              <ellipse
                cx="180"
                cy="126"
                rx="96"
                ry="19"
                fill="url(#bs-glaze-candlelight)"
                opacity={0.35 + glowRatio * 0.65}
              />
            )}

            {/* Glossy liquid specular ribbons along the caramel surface */}
            <path
              d="M92 125 Q138 112 190 113 Q234 114 260 123"
              fill="none"
              stroke="rgba(255, 244, 210, 0.36)"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M114 138 Q166 149 224 143"
              fill="none"
              stroke="rgba(255, 232, 180, 0.28)"
              strokeWidth="2.4"
              strokeLinecap="round"
            />

            {/* 5. Uneven Glossy Butterscotch Caramel Drips Cascading Down Front */}
            {/* Soft shadow lip directly beneath drips */}
            <path
              d="M68 128
                 C68 142 74 146 79 144 C84 142 86 156 91 163 C95 168 99 162 101 151
                 C104 140 112 146 116 159 C120 174 126 179 131 171 C135 163 136 149 142 148
                 C149 148 150 177 156 187 C160 194 167 190 169 175 C171 160 174 152 181 152
                 C187 152 189 165 194 169 C199 173 203 163 206 153 C209 144 216 148 220 168
                 C223 183 229 187 234 178 C238 170 239 151 245 147 C252 144 256 157 261 161
                 C267 165 271 154 274 145 C278 139 286 142 292 130
                 L292 126 A112 24 0 0 1 68 126 Z"
              fill="rgba(58, 22, 4, 0.34)"
              transform="translate(0, 3.5)"
            />
            {/* Main rich glossy amber caramel drip silhouette */}
            <path
              d="M68 128
                 C68 142 74 146 79 144 C84 142 86 156 91 163 C95 168 99 162 101 151
                 C104 140 112 146 116 159 C120 174 126 179 131 171 C135 163 136 149 142 148
                 C149 148 150 177 156 187 C160 194 167 190 169 175 C171 160 174 152 181 152
                 C187 152 189 165 194 169 C199 173 203 163 206 153 C209 144 216 148 220 168
                 C223 183 229 187 234 178 C238 170 239 151 245 147 C252 144 256 157 261 161
                 C267 165 271 154 274 145 C278 139 286 142 292 130
                 L292 126 A112 24 0 0 1 68 126 Z"
              fill="url(#bs-drip-grad)"
            />

            {/* Crisp specular highlight streaks on each hanging caramel drip */}
            {[
              { x: 92, y1: 144, y2: 158 },
              { x: 124, y1: 148, y2: 170 },
              { x: 159, y1: 152, y2: 182 },
              { x: 196, y1: 152, y2: 164 },
              { x: 226, y1: 150, y2: 174 },
              { x: 262, y1: 144, y2: 156 },
            ].map((glint, i) => (
              <line
                key={i}
                x1={glint.x}
                y1={glint.y1}
                x2={glint.x}
                y2={glint.y2}
                stroke="rgba(255, 245, 214, 0.72)"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            ))}

            {/* Top caramel drizzle crunch chips */}
            {TOP_CRUNCH_CHIPS.map((chip, i) => (
              <rect
                key={i}
                x={chip.x - chip.r}
                y={chip.y - chip.r * 0.65}
                width={chip.r * 2}
                height={chip.r * 1.3}
                rx="1.2"
                fill={chip.c}
                transform={`rotate(${chip.rot}, ${chip.x}, ${chip.y})`}
              />
            ))}

            {/* 6. Standing Translucent Amber Butterscotch Toffee Shards */}
            <g>
              {/* Left shard */}
              <polygon
                points="102,126 112,92 124,104 118,128"
                fill="url(#bs-toffee-shard)"
                stroke="rgba(255, 240, 195, 0.65)"
                strokeWidth="0.9"
              />
              {/* Center-left shard */}
              <polygon
                points="160,115 166,85 176,97 171,118"
                fill="url(#bs-toffee-shard)"
                stroke="rgba(255, 240, 195, 0.65)"
                strokeWidth="0.9"
              />
              {/* Right shard */}
              <polygon
                points="236,125 247,89 258,103 249,127"
                fill="url(#bs-toffee-shard)"
                stroke="rgba(255, 240, 195, 0.65)"
                strokeWidth="0.9"
              />
            </g>

            {/* 7. Piped Vanilla-Butterscotch Buttercream Rosettes Around Rim */}
            {ROSETTE_POSITIONS.map((r, i) => (
              <g key={i} transform={`translate(${r.x}, ${r.y}) scale(${r.s})`}>
                {/* Soft base shadow under rosette */}
                <ellipse cx="0" cy="4.5" rx="10.5" ry="6.2" fill="rgba(78, 36, 6, 0.28)" />
                {/* Outer swirled buttercream petal mound */}
                <ellipse cx="0" cy="1" rx="10" ry="7.4" fill="url(#bs-rosette)" />
                {/* Inner piped swirl ridge */}
                <path
                  d="M-6 2 C-6 -4 5 -5 6 0.5 C6.5 4.5 -1 6 -3.5 2.5 C-5 0 -1 -2.5 2 -0.5"
                  fill="none"
                  stroke="rgba(168, 102, 34, 0.42)"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                {/* Cream peak highlight */}
                <ellipse cx="-2" cy="-2.2" rx="3.4" ry="2" fill="rgba(255, 255, 250, 0.72)" />
              </g>
            ))}

            {/* Small butterscotch praline nut garnish nestled on front rosettes */}
            {[112, 148, 182, 218, 252].map((nx, i) => (
              <ellipse
                key={nx}
                cx={nx}
                cy={146 + (i === 2 ? 2 : 0)}
                rx="3.2"
                ry="2.2"
                fill={i % 2 === 0 ? '#A44D12' : '#D9852B'}
                transform={`rotate(${i % 2 === 0 ? -18 : 22}, ${nx}, 147)`}
              />
            ))}

            {/* 8. 5 Interactive Tapered Birthday Candles */}
            {CANDLES.map((candle, i) => {
              const isLit = litCandles[i];
              const style = candleStyles[i];
              const topY = candle.baseY - candle.height;

              return (
                <g
                  key={candle.x}
                  transform={`rotate(${candle.lean}, ${candle.x}, ${candle.baseY})`}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    void extinguishNextOrSpecific(i);
                  }}
                  className={
                    isLit
                      ? 'cursor-pointer outline-none focus:outline-none [-webkit-tap-highlight-color:transparent]'
                      : 'cursor-default outline-none focus:outline-none [-webkit-tap-highlight-color:transparent]'
                  }
                >
                  {/* Generous invisible hit area */}
                  <rect
                    x={candle.x - 16}
                    y={topY - 40}
                    width="32"
                    height={candle.height + 44}
                    fill="transparent"
                  />

                  {/* Tiny wax pool / contact shadow on the glaze */}
                  <ellipse
                    cx={candle.x}
                    cy={candle.baseY + 1}
                    rx="7.5"
                    ry="3"
                    fill="rgba(72, 28, 4, 0.42)"
                  />

                  {/* Realistic wax candle cylinder */}
                  <rect
                    x={candle.x - 4.8}
                    y={topY}
                    width="9.6"
                    height={candle.height}
                    rx="2.6"
                    fill={style.body}
                  />
                  {/* Right cylinder shadow */}
                  <rect
                    x={candle.x + 1.2}
                    y={topY + 1}
                    width="3.6"
                    height={candle.height - 2}
                    rx="1.5"
                    fill="rgba(148, 92, 34, 0.22)"
                  />
                  {/* Spiral festive stripe bands */}
                  {[0.22, 0.44, 0.66, 0.85].map((pct) => {
                    const sy = topY + candle.height * pct;
                    return (
                      <line
                        key={pct}
                        x1={candle.x - 4.6}
                        y1={sy + 2}
                        x2={candle.x + 4.6}
                        y2={sy - 2.5}
                        stroke={style.stripe}
                        strokeWidth="2.1"
                        strokeLinecap="round"
                        opacity="0.88"
                      />
                    );
                  })}
                  {/* Warm translucent top melted wax collar */}
                  <ellipse
                    cx={candle.x}
                    cy={topY + 0.5}
                    rx="4.8"
                    ry="1.8"
                    fill={isLit ? '#FFF4CE' : '#EAE0CF'}
                  />
                  {/* Tiny frozen wax drip bead */}
                  <path
                    d={`M${candle.x - 3.6} ${topY + 1} Q${candle.x - 3.2} ${topY + 8} ${candle.x - 1.9} ${topY + 9} Q${candle.x - 0.8} ${topY + 8} ${candle.x - 1.1} ${topY + 2}`}
                    fill="rgba(255, 250, 238, 0.9)"
                  />

                  {/* Dark charred cotton wick */}
                  <line
                    x1={candle.x}
                    y1={topY}
                    x2={candle.x}
                    y2={topY - 7.5}
                    stroke="#2B1B15"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />

                  {isLit ? (
                    <g>
                      {/* Wide warm radial bloom */}
                      <circle cx={candle.x} cy={topY - 19} r="25" fill="url(#bs-flame-glow)" />
                      {/* Outer warm orange flame */}
                      <path
                        className="animate-flame"
                        style={{
                          transformOrigin: `${candle.x}px ${topY - 6}px`,
                          animationDelay: `${i * 0.16}s`,
                        }}
                        d={`M${candle.x} ${topY - 34} C${candle.x + 8.5} ${topY - 22} ${candle.x + 7.5} ${topY - 9} ${candle.x} ${topY - 6.5} C${candle.x - 7.5} ${topY - 9} ${candle.x - 8.5} ${topY - 22} ${candle.x} ${topY - 34} Z`}
                        fill="#FF981A"
                      />
                      {/* Bright golden mid-flame */}
                      <path
                        className="animate-flame"
                        style={{
                          transformOrigin: `${candle.x}px ${topY - 7}px`,
                          animationDelay: `${i * 0.16}s`,
                        }}
                        d={`M${candle.x} ${topY - 25} C${candle.x + 5} ${topY - 17} ${candle.x + 4.5} ${topY - 9} ${candle.x} ${topY - 7} C${candle.x - 4.5} ${topY - 9} ${candle.x - 5} ${topY - 17} ${candle.x} ${topY - 25} Z`}
                        fill="#FFE680"
                      />
                      {/* Hot white-blue wick base core */}
                      <ellipse
                        cx={candle.x}
                        cy={topY - 9.5}
                        rx="2.1"
                        ry="3.2"
                        fill="#FFFFFF"
                        opacity="0.92"
                      />
                      <ellipse
                        cx={candle.x}
                        cy={topY - 7.6}
                        rx="1.8"
                        ry="1.2"
                        fill="#93C5FD"
                        opacity="0.65"
                      />
                    </g>
                  ) : (
                    <g>
                      {/* Faint ember glow right on the wick tip */}
                      <circle cx={candle.x} cy={topY - 7.5} r="1.4" fill="#F97316" opacity="0.65" />
                      {/* Rising smoke wisp */}
                      <path
                        className="animate-smoke"
                        d={`M${candle.x} ${topY - 8} Q${candle.x - 5} ${topY - 19} ${candle.x + 3} ${topY - 30} Q${candle.x + 7} ${topY - 39} ${candle.x - 1} ${topY - 47}`}
                        fill="none"
                        stroke="rgba(255, 248, 240, 0.72)"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Status & Controls */}
        <div className="flex flex-col items-center gap-3 w-full">
          <p
            className="font-mono-tabular text-xs font-medium drop-shadow"
            style={{ color: softAccent }}
          >
            Candles blown out: {blownCount} / {litCandles.length}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {litCount > 0 && (
              <GlassButton
                size="lg"
                material="tinted"
                style={{ backgroundColor: accent, color: contrastOnAccent }}
                onClick={() => void extinguishNextOrSpecific()}
                icon={<HugeiconsIcon icon={WindPowerIcon} />}
                iconPosition="start"
              >
                Blow Candle
              </GlassButton>
            )}

            {litCount > 0 && (
              <GlassButton
                size="lg"
                material={micActive ? 'tinted' : 'clear'}
                tint={micActive ? undefined : 0}
                onClick={handleToggleMic}
                className={micActive ? 'bg-amber-400 text-neutral-950' : 'text-white'}
                icon={<HugeiconsIcon icon={micActive ? Mic01Icon : MicOff01Icon} />}
                iconPosition="start"
              >
                {micActive ? 'Listening… Blow!' : 'Use Mic to Blow'}
              </GlassButton>
            )}
          </div>

          {micError && (
            <p className="text-xs drop-shadow max-w-xs" style={{ color: softAccent }}>
              {micError}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
