import { PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { clockAudio } from '../audio/clockAudio';
import {
  getSoftAccentHex,
  hexToRgba,
  mixHex,
  normalizeHexColor,
  type CelebrationConfig,
} from '../config/celebrationConfig';
import {
  HOVER_X,
  HOVER_Y,
  PRESS,
  saturate,
  stepSpring,
  type Spring,
} from './liquid-glass/controls/glass/physics';
import { useElementSize } from './liquid-glass/controls/shared';

interface HeartFillGameProps {
  config: CelebrationConfig;
  soundEnabled: boolean;
  onUnlockAudio: () => Promise<boolean>;
  onComplete: () => void;
}

interface TapPop {
  id: number;
  x: number;
  y: number;
  isAlt: boolean;
}

interface Bubble {
  x: number; // 0..1 across heart interior
  y: number; // 0..1 vertical inside liquid
  r: number;
  speed: number;
  phase: number;
}

interface SplashDrop {
  x: number; // heart 200x200 coords
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
}

interface OuterDroplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  color: string;
}

const TARGET_CLICKS = 50;
const VIEW_PAD = 42; // generous padding so liquid wobble & droplets never clip

const HEART_SVG_D =
  'M100 182 C100 182 12 126 12 64 C12 34 36 14 62 14 C79 14 93 24 100 37 C107 24 121 14 138 14 C164 14 188 34 188 64 C188 126 100 182 100 182 Z';
const LEFT_LOBE_GLOSS_D = 'M36 62 C36 42 49 30 64 31 C71 31.5 76 34 79 38';
const RIGHT_LOBE_GLOSS_D = 'M140 28 C154 29 167 40 169 56';
const LOWER_CAUSTIC_D = 'M58 126 C72 144 88 158 100 168 C112 158 128 144 142 126';

let cachedPaths: {
  heart: Path2D;
  leftGloss: Path2D;
  rightGloss: Path2D;
  caustic: Path2D;
} | null = null;

function getHeartPaths() {
  if (!cachedPaths && typeof Path2D !== 'undefined') {
    cachedPaths = {
      heart: new Path2D(HEART_SVG_D),
      leftGloss: new Path2D(LEFT_LOBE_GLOSS_D),
      rightGloss: new Path2D(RIGHT_LOBE_GLOSS_D),
      caustic: new Path2D(LOWER_CAUSTIC_D),
    };
  }
  return cachedPaths;
}

function createInitialBubbles(): Bubble[] {
  return Array.from({ length: 18 }, (_, i) => ({
    x: 0.14 + ((i * 37) % 72) / 100,
    y: 0.12 + ((i * 53) % 82) / 100,
    r: 1.5 + (i % 4) * 1.15,
    speed: 0.15 + (i % 5) * 0.055,
    phase: i * 1.07,
  }));
}

export function HeartFillGame({
  config,
  soundEnabled,
  onUnlockAudio,
  onComplete,
}: HeartFillGameProps) {
  const [clicks, setClicks] = useState(0);
  const [pops, setPops] = useState<TapPop[]>([]);
  const [completed, setCompleted] = useState(false);

  const [boxRef, boxSize] = useElementSize<HTMLButtonElement>();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wakeRef = useRef<(() => void) | null>(null);

  const palette = useMemo(() => {
    const accent = normalizeHexColor(config.accentColor, '#EF4444');
    const soft = getSoftAccentHex(accent);
    return {
      accent,
      soft,
      specular: '#FFFFFF',
      foam: mixHex(accent, '#FFF8FA', 0.86),
      lightStop: mixHex(accent, '#FFFFFF', 0.56),
      midStop: mixHex(accent, '#FFFFFF', 0.14),
      deepStop: mixHex(accent, '#090710', 0.38),
      backWave: hexToRgba(mixHex(accent, '#0B0712', 0.28), 0.72),
      midWave: hexToRgba(mixHex(accent, '#FFFFFF', 0.22), 0.42),
      vesselTop: hexToRgba(mixHex(accent, '#FFFFFF', 0.38), 0.16),
      vesselMid: hexToRgba(mixHex(accent, '#100B18', 0.65), 0.32),
      vesselBot: hexToRgba(mixHex(accent, '#090710', 0.78), 0.52),
      rimOuter: mixHex(accent, '#FFFFFF', 0.74),
      rimInner: mixHex(accent, '#FFFFFF', 0.42),
      glow: mixHex(accent, '#FFEDF3', 0.25),
    };
  }, [config.accentColor]);

  const paletteRef = useRef(palette);
  paletteRef.current = palette;

  const popIdRef = useRef(0);
  const completeTimerRef = useRef<number | null>(null);
  const popTimersRef = useRef<Set<number>>(new Set());

  const sim = useRef({
    targetFill: 0,
    fill: { x: 0, v: 0 } as Spring,
    slosh: { x: 0, v: 0 } as Spring,
    tilt: { x: 0, v: 0 } as Spring,
    waveEnergy: { x: 0, v: 0 } as Spring,
    hx: { x: 0, v: 0 } as Spring,
    hy: { x: 0, v: 0 } as Spring,
    press: { x: 0, v: 0 } as Spring,
    heartbeat: { x: 0, v: 0 } as Spring,
    hover: false,
    pressed: false,
    wavePhase: 0,
    breathPhase: 0,
    pointerX: 0.5,
    pointerY: 0.35,
    clicks: 0,
    completed: false,
    bubbles: createInitialBubbles(),
    splashes: [] as SplashDrop[],
    outerDrops: [] as OuterDroplet[],
  });

  useEffect(() => {
    sim.current.targetFill = clicks / TARGET_CLICKS;
    sim.current.clicks = clicks;
    sim.current.completed = completed;
    wakeRef.current?.();
  }, [clicks, completed]);

  useEffect(() => {
    const popTimers = popTimersRef.current;
    return () => {
      if (completeTimerRef.current) window.clearTimeout(completeTimerRef.current);
      popTimers.forEach((id) => window.clearTimeout(id));
      popTimers.clear();
    };
  }, []);

  const measuredW = boxSize.width > 0 ? boxSize.width : 280;
  const measuredH = boxSize.height > 0 ? boxSize.height : 260;

  // Dedicated high-DPI liquid heart renderer (zero outer circular frame)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let reduced = mq?.matches ?? false;
    const onMqChange = (e: MediaQueryListEvent) => {
      reduced = e.matches;
      wake();
    };
    mq?.addEventListener?.('change', onMqChange);

    let rafId: number | null = null;
    let lastTime = performance.now();
    let disposed = false;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const cssW = measuredW + VIEW_PAD * 2;
      const cssH = measuredH + VIEW_PAD * 2;
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (now: number) => {
      rafId = null;
      if (disposed) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const s = sim.current;
      const p = paletteRef.current;

      resize();

      let keepRunning = false;
      if (reduced) {
        s.fill = { x: s.targetFill, v: 0 };
        s.slosh = { x: 0, v: 0 };
        s.tilt = { x: 0, v: 0 };
        s.waveEnergy = { x: 0, v: 0 };
        s.hx = { x: 0, v: 0 };
        s.hy = { x: 0, v: 0 };
        s.press = { x: s.pressed ? 1 : 0, v: 0 };
        s.heartbeat = { x: 0, v: 0 };
        s.splashes.length = 0;
        s.outerDrops.length = 0;
      } else {
        const a = stepSpring(s.fill, s.targetFill, 11.5, 0.68, dt);
        const b = stepSpring(s.slosh, 0, 12.5, 0.22, dt);
        const b2 = stepSpring(s.tilt, 0, 10, 0.36, dt);
        const c = stepSpring(s.waveEnergy, 0, 6.2, 0.58, dt);
        const hoverTarget = s.hover ? 1 : 0;
        const d = stepSpring(s.hx, hoverTarget, HOVER_X.omega, HOVER_X.zeta, dt);
        const e = stepSpring(s.hy, hoverTarget, HOVER_Y.omega, HOVER_Y.zeta, dt);
        const f = stepSpring(s.press, s.pressed ? 1 : 0, PRESS.omega, PRESS.zeta, dt);
        const g = stepSpring(s.heartbeat, 0, 15, 0.38, dt);

        s.breathPhase += dt * 1.9;
        s.wavePhase += dt * (3.1 + s.waveEnergy.x * 2.8);

        for (const bbl of s.bubbles) {
          bbl.y -= bbl.speed * dt * (1 + s.waveEnergy.x * 0.45);
          if (bbl.y < 0.02) {
            bbl.y = 0.98;
            bbl.x = 0.14 + Math.random() * 0.72;
          }
        }

        // Update internal splash droplets
        for (let i = s.splashes.length - 1; i >= 0; i--) {
          const drop = s.splashes[i];
          drop.life += dt;
          drop.x += drop.vx * dt;
          drop.y += drop.vy * dt;
          drop.vy += 260 * dt;
          if (drop.life >= drop.maxLife) {
            s.splashes.splice(i, 1);
          }
        }

        // Update external burst droplets
        for (let i = s.outerDrops.length - 1; i >= 0; i--) {
          const drop = s.outerDrops[i];
          drop.life += dt;
          drop.x += drop.vx * dt;
          drop.y += drop.vy * dt;
          drop.vx *= 0.96;
          drop.vy += 120 * dt;
          if (drop.life >= drop.maxLife) {
            s.outerDrops.splice(i, 1);
          }
        }

        keepRunning =
          a ||
          b ||
          b2 ||
          c ||
          d ||
          e ||
          f ||
          g ||
          s.splashes.length > 0 ||
          s.outerDrops.length > 0 ||
          true; // subtle continuous liquid breathing wave
      }

      const cssW = measuredW + VIEW_PAD * 2;
      const cssH = measuredH + VIEW_PAD * 2;
      ctx.clearRect(0, 0, cssW, cssH);

      const cx = cssW / 2;
      const cy = cssH / 2 + 2;
      const baseScale = Math.min(measuredW, measuredH) / 196;
      const fillRatio = saturate(s.fill.x);
      const pressBoost = saturate(s.press.x);

      // Gentle liquid droplet squish & breath wobble
      const breathX = reduced ? 0 : Math.sin(s.breathPhase) * 0.016;
      const breathY = reduced ? 0 : Math.cos(s.breathPhase * 1.15) * 0.014;
      const energyWobble = reduced ? 0 : Math.sin(s.wavePhase * 1.7) * s.waveEnergy.x * 0.022;
      const pulse = s.heartbeat.x * 0.11;

      const scaleX = baseScale * (1 + s.hx.x * 0.045 + pressBoost * 0.065 + pulse + breathX + energyWobble);
      const scaleY = baseScale * (1 + s.hy.x * 0.032 - pressBoost * 0.055 + pulse + breathY - energyWobble * 0.85);
      const tiltRad = s.tilt.x * 0.11;

      const paths = getHeartPaths();
      if (paths) {
        // 1. Soft organic heart-shaped drop shadow & ambient glow (NO circular border)
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tiltRad);
        ctx.scale(scaleX, scaleY);
        ctx.translate(-100, -98);

        ctx.save();
        ctx.shadowColor = hexToRgba(p.accent, 0.34 + fillRatio * 0.36);
        ctx.shadowBlur = 24 + fillRatio * 22 + pressBoost * 8;
        ctx.shadowOffsetY = 12;
        ctx.fillStyle = hexToRgba(p.accent, 0.08 + fillRatio * 0.16);
        ctx.fill(paths.heart);
        ctx.restore();

        // 2. Translucent liquid-crystal heart body base
        const lightOffX = (s.pointerX - 0.5) * 44;
        const lightOffY = (s.pointerY - 0.5) * 36;
        const vesselGrad = ctx.createRadialGradient(
          74 + lightOffX * 0.6,
          56 + lightOffY * 0.6,
          8,
          100,
          106,
          122,
        );
        vesselGrad.addColorStop(0, p.vesselTop);
        vesselGrad.addColorStop(0.55, p.vesselMid);
        vesselGrad.addColorStop(1, p.vesselBot);
        ctx.fillStyle = vesselGrad;
        ctx.fill(paths.heart);

        // 3. Clip sloshing multi-layer liquid, ripples, foam & bubbles INSIDE the heart
        ctx.save();
        ctx.clip(paths.heart);

        // Slight inner chromatic edge tint inside the heart lobes
        const innerTint = ctx.createLinearGradient(0, 14, 0, 182);
        innerTint.addColorStop(0, hexToRgba(p.soft, 0.18));
        innerTint.addColorStop(0.45, hexToRgba(p.accent, 0.04));
        innerTint.addColorStop(1, hexToRgba(p.deepStop, 0.36));
        ctx.fillStyle = innerTint;
        ctx.fillRect(0, 0, 200, 200);

        if (fillRatio > 0.002) {
          const baseWaveY = 181 - fillRatio * 168;
          const amp = 3.8 + s.waveEnergy.x * 6.4;
          const sloshTilt = s.slosh.x * 20;

          // Layer A: Deep back liquid swell
          ctx.beginPath();
          ctx.moveTo(0, 205);
          for (let x = 0; x <= 200; x += 5) {
            const normX = (x - 100) / 100;
            const y =
              baseWaveY -
              2 +
              normX * sloshTilt * 0.6 +
              Math.sin(x * 0.058 - s.wavePhase * 0.85 + 1.5) * (amp * 0.85) +
              Math.cos(x * 0.095 + s.wavePhase * 1.1) * (amp * 0.25);
            ctx.lineTo(x, y);
          }
          ctx.lineTo(200, 205);
          ctx.closePath();
          ctx.fillStyle = p.backWave;
          ctx.fill();

          // Layer B: Mid translucent shimmering ripple
          ctx.beginPath();
          ctx.moveTo(0, 205);
          for (let x = 0; x <= 200; x += 5) {
            const normX = (x - 100) / 100;
            const y =
              baseWaveY +
              1 +
              normX * sloshTilt * 0.85 +
              Math.sin(x * 0.068 + s.wavePhase * 1.18 + 0.6) * (amp * 0.68);
            ctx.lineTo(x, y);
          }
          ctx.lineTo(200, 205);
          ctx.closePath();
          ctx.fillStyle = p.midWave;
          ctx.fill();

          // Layer C: Main vibrant liquid body with volumetric vertical gradient
          ctx.beginPath();
          ctx.moveTo(0, 205);
          for (let x = 0; x <= 200; x += 4) {
            const normX = (x - 100) / 100;
            const y =
              baseWaveY +
              normX * sloshTilt +
              Math.sin(x * 0.052 + s.wavePhase) * amp +
              Math.cos(x * 0.12 - s.wavePhase * 1.45) * (amp * 0.32);
            ctx.lineTo(x, y);
          }
          ctx.lineTo(200, 205);
          ctx.closePath();

          const liqGrad = ctx.createLinearGradient(0, baseWaveY - 12, 0, 184);
          liqGrad.addColorStop(0, p.lightStop);
          liqGrad.addColorStop(0.24, p.midStop);
          liqGrad.addColorStop(0.68, p.accent);
          liqGrad.addColorStop(1, p.deepStop);
          ctx.fillStyle = liqGrad;
          ctx.fill();

          // Sub-surface glossy internal glow beneath the meniscus
          const crestGlow = ctx.createRadialGradient(
            100 + lightOffX * 0.45,
            baseWaveY + 12,
            6,
            100,
            Math.min(165, baseWaveY + 34),
            88,
          );
          crestGlow.addColorStop(0, hexToRgba('#FFFFFF', 0.28 + s.waveEnergy.x * 0.12));
          crestGlow.addColorStop(0.5, hexToRgba(p.lightStop, 0.12));
          crestGlow.addColorStop(1, hexToRgba(p.accent, 0));
          ctx.fillStyle = crestGlow;
          ctx.fillRect(0, Math.max(0, baseWaveY - 10), 200, 200);

          // Bright liquid meniscus crest highlight
          ctx.beginPath();
          for (let x = 0; x <= 200; x += 4) {
            const normX = (x - 100) / 100;
            const y =
              baseWaveY +
              normX * sloshTilt +
              Math.sin(x * 0.052 + s.wavePhase) * amp +
              Math.cos(x * 0.12 - s.wavePhase * 1.45) * (amp * 0.32);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = hexToRgba(p.foam, 0.9);
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.stroke();

          // Rising glossy bubbles inside the liquid
          for (const bbl of s.bubbles) {
            const bx = 22 + bbl.x * 156 + Math.sin(s.wavePhase * 0.9 + bbl.phase) * 4.5;
            const liquidHeight = Math.max(10, 178 - baseWaveY);
            const by = baseWaveY + 6 + bbl.y * liquidHeight;
            if (by > baseWaveY + 4 && by < 176) {
              ctx.beginPath();
              ctx.arc(bx, by, bbl.r, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(255, 248, 252, 0.28)';
              ctx.fill();
              // Tiny specular highlight dot on bubble
              ctx.beginPath();
              ctx.arc(bx - bbl.r * 0.32, by - bbl.r * 0.32, Math.max(0.5, bbl.r * 0.28), 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
              ctx.fill();
            }
          }

          // Splash droplets leaping off the surface inside the heart
          for (const drop of s.splashes) {
            const alpha = Math.max(0, 1 - drop.life / drop.maxLife);
            ctx.beginPath();
            ctx.arc(drop.x, drop.y, drop.r * (0.55 + alpha * 0.45), 0, Math.PI * 2);
            ctx.fillStyle = hexToRgba(p.foam, alpha * 0.9);
            ctx.fill();
          }
        } else {
          // Subtle resting liquid droplet pooled at the very tip of the empty heart
          const poolGrad = ctx.createRadialGradient(100, 166, 2, 100, 168, 26);
          poolGrad.addColorStop(0, hexToRgba(p.lightStop, 0.52));
          poolGrad.addColorStop(1, hexToRgba(p.accent, 0));
          ctx.fillStyle = poolGrad;
          ctx.fillRect(66, 144, 68, 42);
        }

        // Bottom inner caustic refraction sheen along the heart point
        ctx.save();
        ctx.strokeStyle = hexToRgba('#FFFFFF', 0.18 + fillRatio * 0.32);
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.stroke(paths.caustic);
        ctx.restore();

        // Upper-left soft internal specular reflection inside the glass heart
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
        ctx.lineWidth = 6.2;
        ctx.lineCap = 'round';
        ctx.stroke(paths.leftGloss);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
        ctx.lineWidth = 3.2;
        ctx.stroke(paths.rightGloss);
        ctx.restore();

        // Subtle inner rim light (darkened shadow at bottom edge + bright lip at top)
        const rimGrad = ctx.createLinearGradient(0, 14, 0, 184);
        rimGrad.addColorStop(0, hexToRgba('#FFFFFF', 0.78));
        rimGrad.addColorStop(0.42, hexToRgba(p.rimInner, 0.42));
        rimGrad.addColorStop(0.82, hexToRgba(p.accent, 0.58));
        rimGrad.addColorStop(1, hexToRgba('#FFFFFF', 0.72));
        ctx.strokeStyle = rimGrad;
        ctx.lineWidth = 6.5;
        ctx.lineJoin = 'round';
        ctx.stroke(paths.heart);

        ctx.restore(); // unclip heart

        // 4. Crisp outer translucent liquid-crystal edge stroke
        const outerEdge = ctx.createLinearGradient(0, 14, 0, 182);
        outerEdge.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
        outerEdge.addColorStop(0.5, hexToRgba(p.rimOuter, 0.78));
        outerEdge.addColorStop(1, hexToRgba(p.soft, 0.92));
        ctx.strokeStyle = outerEdge;
        ctx.lineWidth = 2.5;
        ctx.lineJoin = 'round';
        ctx.stroke(paths.heart);

        // Specular bead glint on left lobe curve
        ctx.beginPath();
        ctx.ellipse(48, 43, 6.2, 3.2, -0.58, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
        ctx.fill();

        // Tiny secondary glint on right lobe
        ctx.beginPath();
        ctx.ellipse(156, 39, 3.4, 1.9, 0.62, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.fill();

        // 5. External tiny splash droplets springing outside on taps
        for (const drop of s.outerDrops) {
          const alpha = Math.max(0, 1 - drop.life / drop.maxLife);
          ctx.beginPath();
          ctx.arc(drop.x, drop.y, drop.r * (0.45 + alpha * 0.55), 0, Math.PI * 2);
          ctx.fillStyle = hexToRgba(drop.color, alpha * 0.88);
          ctx.fill();
        }

        // 6. Clean high-contrast centered counter inside the liquid heart
        ctx.font = '700 32px Fredoka, "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(10, 8, 16, 0.56)';
        ctx.fillText(`${s.clicks} / ${TARGET_CLICKS}`, 100, 99.5);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(`${s.clicks} / ${TARGET_CLICKS}`, 100, 97);

        if (s.completed) {
          ctx.font = '600 13.5px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.fillStyle = '#FFF4D6';
          ctx.fillText('★ Full!', 100, 124);
        }

        ctx.restore();
      }

      if (keepRunning && !reduced) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    const wake = () => {
      if (disposed || rafId !== null) return;
      lastTime = performance.now();
      rafId = requestAnimationFrame(drawFrame);
    };
    wakeRef.current = wake;
    wake();

    return () => {
      disposed = true;
      wakeRef.current = null;
      mq?.removeEventListener?.('change', onMqChange);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [measuredW, measuredH]);

  const registerTap = useCallback(
    async (clientX?: number, clientY?: number, rect?: DOMRect) => {
      if (completed) return;

      if (soundEnabled) {
        await onUnlockAudio();
      }

      const s = sim.current;
      const p = paletteRef.current;
      const relX =
        clientX !== undefined && rect && rect.width > 0
          ? ((clientX - rect.left) / rect.width - 0.5) * 2
          : (Math.random() - 0.5) * 1.4;
      const sloshDir =
        Math.abs(relX) < 0.14 ? (popIdRef.current % 2 === 0 ? 1 : -1) : Math.sign(relX);

      // Strong liquid impulse, tilt, and heartbeat bounce on tap
      s.slosh.v += sloshDir * 5.8;
      s.tilt.v += sloshDir * 1.4;
      s.waveEnergy.v = Math.min(s.waveEnergy.v + 6.4, 10);
      s.heartbeat.v += 2.3;
      s.hx.v += 2.1;
      s.hy.v -= 1.8;

      // Spawn inner meniscus splash drops
      const fillRatio = saturate(s.fill.x);
      const waveY = 178 - fillRatio * 164;
      for (let i = 0; i < 4; i++) {
        s.splashes.push({
          x: 68 + Math.random() * 64,
          y: Math.max(36, waveY),
          vx: (Math.random() - 0.5) * 110 + sloshDir * 24,
          vy: -65 - Math.random() * 85,
          r: 2 + Math.random() * 2.4,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.25,
        });
      }

      // Spawn tiny outer shimmering liquid droplets bursting off the heart rim
      const outerCount = 5;
      for (let i = 0; i < outerCount; i++) {
        const angle = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
        const speed = 75 + Math.random() * 90;
        s.outerDrops.push({
          x: 100 + Math.cos(angle) * 62,
          y: 72 + Math.sin(angle) * 44,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 25,
          r: 2.1 + Math.random() * 2.4,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.28,
          color: i % 2 === 0 ? p.soft : '#FDE68A',
        });
      }

      wakeRef.current?.();

      setClicks((prev) => {
        if (prev >= TARGET_CLICKS) return prev;
        const next = prev + 1;

        if (soundEnabled) {
          if (next === TARGET_CLICKS) {
            clockAudio.playHeartComplete(0.85);
          } else {
            clockAudio.playHeartTap(next, TARGET_CLICKS, 0.8);
          }
        }

        if (next === TARGET_CLICKS) {
          setCompleted(true);
          // Celebratory burst of golden/accent liquid droplets
          for (let i = 0; i < 18; i++) {
            const angle = (i / 18) * Math.PI * 2 + Math.random() * 0.25;
            const speed = 95 + Math.random() * 115;
            s.outerDrops.push({
              x: 100 + Math.cos(angle) * 58,
              y: 94 + Math.sin(angle) * 52,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed - 35,
              r: 2.4 + Math.random() * 2.8,
              life: 0,
              maxLife: 0.75 + Math.random() * 0.35,
              color: i % 3 === 0 ? '#FDE68A' : p.soft,
            });
          }
          completeTimerRef.current = window.setTimeout(() => {
            onComplete();
          }, 980);
        }

        return next;
      });

      const x =
        clientX !== undefined && rect
          ? clientX - rect.left
          : 120 + (Math.random() - 0.5) * 64;
      const y =
        clientY !== undefined && rect
          ? clientY - rect.top
          : 110 + (Math.random() - 0.5) * 44;

      const id = ++popIdRef.current;
      setPops((prev) => [
        ...prev.slice(-10),
        { id, x, y, isAlt: id % 2 === 0 },
      ]);
      const cleanupId = window.setTimeout(() => {
        popTimersRef.current.delete(cleanupId);
        setPops((prev) => prev.filter((item) => item.id !== id));
      }, 650);
      popTimersRef.current.add(cleanupId);
    },
    [completed, soundEnabled, onUnlockAudio, onComplete],
  );

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    sim.current.pressed = true;
    const rect = e.currentTarget.getBoundingClientRect();
    sim.current.pointerX = (e.clientX - rect.left) / Math.max(1, rect.width);
    sim.current.pointerY = (e.clientY - rect.top) / Math.max(1, rect.height);
    wakeRef.current?.();
    void registerTap(e.clientX, e.clientY, rect);
  };

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    sim.current.pointerX = (e.clientX - rect.left) / Math.max(1, rect.width);
    sim.current.pointerY = (e.clientY - rect.top) / Math.max(1, rect.height);
  };

  const progress = clicks / TARGET_CLICKS;

  const statusText = completed
    ? `Heart Filled! ★ Overflowing with ${config.occasionName} cheer!`
    : clicks === 0
      ? 'Tap rapidly on the liquid heart 50 times to fill it up'
      : clicks < 18
        ? 'Keep tapping fast!'
        : clicks < 36
          ? 'Halfway full — keep the momentum going!'
          : 'Almost bursting — just a few more!';

  return (
    <section
      aria-label="Fill the Heart Minigame"
      className="relative z-20 w-full max-w-xl mx-auto px-5 flex flex-col items-center justify-center text-center animate-card-enter"
    >
      <div className="flex flex-col items-center gap-6">
        <div className="space-y-1.5">
          <p
            className="font-display text-xs sm:text-sm font-medium tracking-wide drop-shadow"
            style={{ color: palette.soft }}
          >
            {config.occasionName} · Step 1 of 2
          </p>
          <h1
            className="font-display font-bold text-white text-balance leading-tight drop-shadow-[0_3px_14px_rgba(0,0,0,0.65)]"
            style={{ fontSize: 'clamp(1.9rem, 4.4vw, 2.8rem)' }}
          >
            Fill the Heart
          </h1>
          <p className="text-sm sm:text-base text-white/90 drop-shadow">
            {statusText}
          </p>
        </div>

        {/* Pure Liquid Heart Vessel (No Outer Circle) */}
        <div className="relative flex items-center justify-center py-2">
          {/* Soft diffuse radial aura that radiates behind the heart */}
          <div
            aria-hidden="true"
            className="absolute w-72 h-64 pointer-events-none transition-all duration-300"
            style={{
              background: `radial-gradient(ellipse 52% 48% at 50% 52%, ${hexToRgba(palette.glow, 0.42)} 0%, ${hexToRgba(palette.accent, 0.14)} 48%, transparent 74%)`,
              opacity: 0.3 + progress * 0.55,
              transform: `scale(${0.86 + progress * 0.34})`,
            }}
          />

          <button
            ref={boxRef}
            type="button"
            onPointerEnter={() => {
              sim.current.hover = true;
              wakeRef.current?.();
            }}
            onPointerLeave={() => {
              sim.current.hover = false;
              sim.current.pressed = false;
              wakeRef.current?.();
            }}
            onPointerMove={handlePointerMove}
            onPointerDown={handlePointerDown}
            onPointerUp={() => {
              sim.current.pressed = false;
              wakeRef.current?.();
            }}
            onPointerCancel={() => {
              sim.current.pressed = false;
              wakeRef.current?.();
            }}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                void registerTap();
              }
            }}
            aria-label={`Tap heart to fill (${clicks} of ${TARGET_CLICKS})`}
            className="relative w-64 h-60 sm:w-76 sm:h-68 flex items-center justify-center cursor-pointer select-none touch-manipulation outline-none [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white rounded-3xl bg-transparent"
          >
            {/* Fallback accessible text shown only before canvas paint */}
            <span className="sr-only">
              {clicks} of {TARGET_CLICKS}
              {completed && (
                <span>
                  <Sparkles className="inline w-3.5 h-3.5 ml-1" /> Full
                </span>
              )}
            </span>

            <canvas
              ref={canvasRef}
              aria-hidden="true"
              className="pointer-events-none absolute z-10"
              style={{
                left: -VIEW_PAD,
                top: -VIEW_PAD,
                width: measuredW + VIEW_PAD * 2,
                height: measuredH + VIEW_PAD * 2,
              }}
            />

            {pops.map((p) => (
              <span
                key={p.id}
                aria-hidden="true"
                className="animate-heart-pop absolute z-20 pointer-events-none font-display font-bold text-sm drop-shadow"
                style={{
                  left: `${p.x}px`,
                  top: `${p.y}px`,
                  color: p.isAlt ? palette.soft : '#FDE68A',
                }}
              >
                {p.isAlt ? '+1 ★' : '+1 ♥'}
              </span>
            ))}
          </button>
        </div>

        {/* Clean Fill Meter */}
        <div className="w-full max-w-xs">
          <div className="w-full h-2.5 rounded-full bg-white/18 overflow-hidden border border-white/15">
            <div
              className="h-full rounded-full transition-[width] duration-150 ease-out"
              style={{
                width: `${progress * 100}%`,
                backgroundImage: `linear-gradient(to right, ${palette.accent}, #FBBF24)`,
              }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
