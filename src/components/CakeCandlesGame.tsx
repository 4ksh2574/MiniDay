import { useCallback, useEffect, useRef, useState } from 'react';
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

const CANDLE_X_POSITIONS = [74, 107, 140, 173, 206];

export function CakeCandlesGame({
  config,
  soundEnabled,
  onUnlockAudio,
  onComplete,
}: CakeCandlesGameProps) {
  const accent = normalizeHexColor(config.accentColor, '#EF4444');
  const softAccent = getSoftAccentHex(accent);
  const contrastOnAccent = getContrastTextColor(accent);
  const candleColors = [
    accent,
    '#FBBF24',
    mixHex(accent, '#FB7185', 0.55),
    '#34D399',
    softAccent,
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
    [soundEnabled, onUnlockAudio, stopMic, onComplete]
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

  return (
    <section
      aria-label="Blow Out the Birthday Candles Minigame"
      className="relative z-20 w-full max-w-xl mx-auto px-5 flex flex-col items-center justify-center text-center animate-card-enter"
    >
      {/* Box-free open cake stage so no box appears around the candles */}
      <div className="flex flex-col items-center gap-5">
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

        {/* Open Floating Birthday Cake with Soft Golden Candle Glow */}
        <div className="relative w-full max-w-[310px] sm:max-w-[350px] pt-3">
          {litCount > 0 && (
            <div
              aria-hidden="true"
              className="absolute top-0 left-1/2 -translate-x-1/2 w-56 h-24 rounded-full bg-[#FFE08A]/20 blur-2xl pointer-events-none"
            />
          )}

          <svg
            viewBox="0 0 280 235"
            className="w-full h-auto drop-shadow-[0_18px_36px_rgba(0,0,0,0.55)] select-none outline-none [-webkit-tap-highlight-color:transparent]"
          >
            <defs>
              <radialGradient id="flameGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(255, 224, 130, 0.78)" />
                <stop offset="100%" stopColor="rgba(255, 190, 90, 0)" />
              </radialGradient>
              <linearGradient id="cakeBody" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFE6ED" />
                <stop offset="100%" stopColor="#F8C2D1" />
              </linearGradient>
              <linearGradient id="cakeLower" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FAD2DE" />
                <stop offset="100%" stopColor="#EE9EB4" />
              </linearGradient>
            </defs>

            {/* Cake Plate */}
            <ellipse
              cx="140"
              cy="214"
              rx="118"
              ry="13"
              fill="#FFF4EC"
              stroke="#E6C6B8"
              strokeWidth="2"
            />

            {/* Lower Cake Tier */}
            <rect
              x="44"
              y="148"
              width="192"
              height="62"
              rx="14"
              fill="url(#cakeLower)"
              stroke="#D87E99"
              strokeWidth="2"
            />
            <path
              d="M44 156 Q60 172 76 156 Q92 174 108 156 Q124 172 140 156 Q156 174 172 156 Q188 172 204 156 Q220 170 236 156 L236 148 Q236 138 222 138 L58 138 Q44 138 44 148 Z"
              fill="#FFFDF9"
            />

            {/* Upper Cake Tier */}
            <rect
              x="64"
              y="100"
              width="152"
              height="48"
              rx="12"
              fill="url(#cakeBody)"
              stroke="#E38FA8"
              strokeWidth="2"
            />
            <path
              d="M64 108 Q79 124 94 108 Q109 124 124 108 Q140 125 156 108 Q171 124 186 108 Q201 122 216 108 L216 100 Q216 90 202 90 L78 90 Q64 90 64 100 Z"
              fill="#FFFDF9"
            />

            {/* Cute Berry & Cream Toppings on Upper Frosting */}
            {[90, 123, 156, 190].map((bx) => (
              <g key={bx}>
                <circle cx={bx} cy="90" r="5.5" fill="#E35574" />
                <circle cx={bx - 1.5} cy="88" r="1.5" fill="rgba(255,255,255,0.65)" />
              </g>
            ))}

            {/* Decorative Sprinkles */}
            <circle cx="80" cy="184" r="3.5" fill="#FFFDF9" />
            <circle cx="110" cy="190" r="3.5" fill="#FFE08A" />
            <circle cx="140" cy="182" r="3.5" fill="#B8E3D0" />
            <circle cx="170" cy="190" r="3.5" fill="#FFFDF9" />
            <circle cx="200" cy="183" r="3.5" fill="#FFE08A" />

            {/* 5 Interactive Candles — zero focus box on click */}
            {CANDLE_X_POSITIONS.map((cx, i) => {
              const isLit = litCandles[i];
              const color = candleColors[i];

              return (
                <g
                  key={cx}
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
                    x={cx - 17}
                    y="12"
                    width="34"
                    height="84"
                    fill="transparent"
                  />

                  <rect
                    x={cx - 5.5}
                    y="54"
                    width="11"
                    height="38"
                    rx="4"
                    fill={color}
                    stroke="#FFFDF9"
                    strokeWidth="1.5"
                  />
                  <path
                    d={`M${cx - 4.5} 65 L${cx + 4.5} 61 M${cx - 4.5} 77 L${cx + 4.5} 73`}
                    stroke="rgba(255,255,255,0.65)"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />

                  <line
                    x1={cx}
                    y1="54"
                    x2={cx}
                    y2="46"
                    stroke="#4A2D37"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />

                  {isLit ? (
                    <g>
                      <circle cx={cx} cy="34" r="22" fill="url(#flameGlow)" />
                      <path
                        className="animate-flame"
                        style={{
                          transformOrigin: `${cx}px 46px`,
                          animationDelay: `${i * 0.17}s`,
                        }}
                        d={`M${cx} 20 C${cx + 9} 31 ${cx + 8} 44 ${cx} 47 C${cx - 8} 44 ${cx - 9} 31 ${cx} 20 Z`}
                        fill="#FFAE34"
                      />
                      <path
                        className="animate-flame"
                        style={{
                          transformOrigin: `${cx}px 45px`,
                          animationDelay: `${i * 0.17}s`,
                        }}
                        d={`M${cx} 29 C${cx + 4.5} 36 ${cx + 4} 44 ${cx} 46 C${cx - 4} 44 ${cx - 4.5} 36 ${cx} 29 Z`}
                        fill="#FFF6B8"
                      />
                    </g>
                  ) : (
                    <path
                      className="animate-smoke"
                      d={`M${cx} 45 Q${cx - 5} 34 ${cx + 2} 25 Q${cx + 6} 17 ${cx - 1} 10`}
                      fill="none"
                      stroke="rgba(255,245,250,0.8)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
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
