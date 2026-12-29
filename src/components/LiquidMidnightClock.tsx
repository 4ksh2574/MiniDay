import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getSoftAccentHex,
  hexToRgba,
  mixHex,
  normalizeHexColor,
} from '../config/celebrationConfig';
import {
  HOVER_X,
  HOVER_Y,
  PRESS,
  lerp,
  saturate,
  stepSpring,
  type LensState,
  type Spring,
} from './liquid-glass/controls/glass/physics';
import { useGlassCanvas } from './liquid-glass/controls/glass/useGlassCanvas';
import { useElementSize } from './liquid-glass/controls/shared';

interface LiquidMidnightClockProps {
  targetIsoIst: string;
  accentColor: string;
  isGrandHour: boolean;
  onTap?: () => void;
}

const DESIGN_SIZE = 168;
const MARGIN = 36;

/** Extracts target hour (0-23) and minute (0-59) in IST from an ISO string. */
function getIstHourMinute(istIso: string): { hour: number; minute: number } {
  const match = /T(\d{2}):(\d{2})/.exec(istIso);
  if (match) {
    return {
      hour: parseInt(match[1], 10) % 12,
      minute: parseInt(match[2], 10) % 60,
    };
  }
  return { hour: 0, minute: 0 };
}

function drawDauphineHand(
  ctx: CanvasRenderingContext2D,
  angleRad: number,
  length: number,
  tail: number,
  halfWidth: number,
  leftColor: string,
  rightColor: string,
  lumeColor: string,
  shadowAlpha = 0.45,
) {
  ctx.save();
  ctx.rotate(angleRad);

  // Floating shadow above dial surface
  ctx.save();
  ctx.translate(1.8, 3.2);
  ctx.beginPath();
  ctx.moveTo(0, -length);
  ctx.lineTo(halfWidth, 0);
  ctx.lineTo(0, tail);
  ctx.lineTo(-halfWidth, 0);
  ctx.closePath();
  ctx.fillStyle = `rgba(0, 0, 0, ${shadowAlpha})`;
  ctx.fill();
  ctx.restore();

  // Right facet
  ctx.beginPath();
  ctx.moveTo(0, -length);
  ctx.lineTo(halfWidth, 0);
  ctx.lineTo(0, tail);
  ctx.closePath();
  ctx.fillStyle = rightColor;
  ctx.fill();

  // Left facet
  ctx.beginPath();
  ctx.moveTo(0, -length);
  ctx.lineTo(0, tail);
  ctx.lineTo(-halfWidth, 0);
  ctx.closePath();
  ctx.fillStyle = leftColor;
  ctx.fill();

  // Luminous center inlay groove
  ctx.beginPath();
  ctx.moveTo(0, -length * 0.82);
  ctx.lineTo(0, -length * 0.16);
  ctx.strokeStyle = lumeColor;
  ctx.lineWidth = Math.max(1.2, halfWidth * 0.34);
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.restore();
}

export function LiquidMidnightClock({
  targetIsoIst,
  accentColor,
  isGrandHour,
  onTap,
}: LiquidMidnightClockProps) {
  const [boxRef, boxSize] = useElementSize<HTMLButtonElement>();
  const [fontsReady, setFontsReady] = useState(false);

  const targetTime = useMemo(() => getIstHourMinute(targetIsoIst), [targetIsoIst]);
  const targetHourAngle = ((targetTime.hour + targetTime.minute / 60) * Math.PI) / 6;
  const targetMinuteAngle = (targetTime.minute * Math.PI) / 30;

  const palette = useMemo(() => {
    const accent = normalizeHexColor(accentColor, '#EF4444');
    const soft = getSoftAccentHex(accent);
    return {
      accent,
      soft,
      dialCore: mixHex(accent, '#10121E', 0.84),
      dialMid: mixHex(accent, '#090B14', 0.9),
      dialRim: '#05060B',
      bezelOuter: isGrandHour ? '#FDE68A' : mixHex(accent, '#E2E8F0', 0.72),
      bezelMid: isGrandHour ? '#D97706' : mixHex(accent, '#334155', 0.65),
      bezelDark: '#161822',
      frostCenter: mixHex(accent, '#0C0E18', 0.78),
      frostEdge: mixHex(accent, '#06070D', 0.88),
      gold: '#FBBF24',
      goldLight: '#FEF3C7',
    };
  }, [accentColor, isGrandHour]);

  const paletteRef = useRef(palette);
  paletteRef.current = palette;
  const anglesRef = useRef({ hour: targetHourAngle, minute: targetMinuteAngle });
  anglesRef.current = { hour: targetHourAngle, minute: targetMinuteAngle };

  const sim = useRef({
    strikeMinute: { x: -0.95, v: 0 } as Spring, // sweeps clockwise into exact target minute
    strikeHour: { x: -0.22, v: 0 } as Spring,
    secondSweep: { x: -Math.PI * 0.42, v: 0 } as Spring,
    ripple: { x: 0, v: 0 } as Spring,
    hx: { x: 0, v: 0 } as Spring,
    hy: { x: 0, v: 0 } as Spring,
    press: { x: 0, v: 0 } as Spring,
    hover: false,
    pressed: false,
    shimmerPhase: 0,
    rippleProgress: 1,
    hasMounted: false,
  });

  useEffect(() => {
    let active = true;
    document.fonts?.ready.then(() => {
      if (active) setFontsReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const measuredSize = boxSize.width > 0 ? boxSize.width : DESIGN_SIZE;
  const unit = measuredSize / DESIGN_SIZE;

  const { canvasRef, invalidate } = useGlassCanvas({
    width: (DESIGN_SIZE + MARGIN * 2) * unit,
    height: (DESIGN_SIZE + MARGIN * 2) * unit,
    unit,
    cursorLight: true,
    step(dt, reduced) {
      const s = sim.current;
      if (reduced) {
        s.strikeMinute = { x: 0, v: 0 };
        s.strikeHour = { x: 0, v: 0 };
        s.secondSweep = { x: 0, v: 0 };
        s.hx = { x: 0, v: 0 };
        s.hy = { x: 0, v: 0 };
        s.press = { x: s.pressed ? 1 : 0, v: 0 };
        s.rippleProgress = 1;
        return false;
      }

      if (!s.hasMounted) {
        s.hasMounted = true;
        s.rippleProgress = 0;
      }

      const m = stepSpring(s.strikeMinute, 0, 7.2, 0.52, dt);
      const h = stepSpring(s.strikeHour, 0, 6.2, 0.65, dt);
      const sec = stepSpring(s.secondSweep, 0, 5.4, 0.44, dt);
      const rp = stepSpring(s.ripple, 0, 12, 0.36, dt);
      const hoverTarget = s.hover ? 1 : 0;
      const a = stepSpring(s.hx, hoverTarget, HOVER_X.omega, HOVER_X.zeta, dt);
      const b = stepSpring(s.hy, hoverTarget, HOVER_Y.omega, HOVER_Y.zeta, dt);
      const c = stepSpring(s.press, s.pressed ? 1 : 0, PRESS.omega, PRESS.zeta, dt);

      s.shimmerPhase += dt * 1.45;
      let rippling = false;
      if (s.rippleProgress < 1) {
        s.rippleProgress = Math.min(1, s.rippleProgress + dt * 0.85);
        rippling = true;
      }

      // Gentle continuous liquid sheen shimmer across the dome
      return m || h || sec || rp || a || b || c || rippling || true;
    },
    draw(bg): LensState {
      const s = sim.current;
      const p = paletteRef.current;
      const sizePx = measuredSize;
      const cx = (MARGIN + DESIGN_SIZE / 2) * unit;
      const cy = (MARGIN + DESIGN_SIZE / 2) * unit;
      const outerR = sizePx * 0.48;
      const bezelW = outerR * 0.115;
      const dialR = outerR - bezelW;

      // 1. Machined Metallic Bezel Outer Ring
      bg.save();
      const bezelGrad = bg.createLinearGradient(
        cx - outerR,
        cy - outerR,
        cx + outerR,
        cy + outerR,
      );
      bezelGrad.addColorStop(0, p.bezelOuter);
      bezelGrad.addColorStop(0.28, p.bezelMid);
      bezelGrad.addColorStop(0.55, p.bezelDark);
      bezelGrad.addColorStop(0.82, p.bezelMid);
      bezelGrad.addColorStop(1, p.bezelOuter);

      bg.beginPath();
      bg.arc(cx, cy, outerR, 0, Math.PI * 2);
      bg.fillStyle = bezelGrad;
      bg.fill();

      // Subtle inner chamfer bevel inside bezel
      const innerChamfer = bg.createLinearGradient(
        cx + dialR,
        cy + dialR,
        cx - dialR,
        cy - dialR,
      );
      innerChamfer.addColorStop(0, 'rgba(255,255,255,0.45)');
      innerChamfer.addColorStop(0.5, 'rgba(0,0,0,0.65)');
      innerChamfer.addColorStop(1, 'rgba(255,255,255,0.28)');
      bg.beginPath();
      bg.arc(cx, cy, dialR + bezelW * 0.22, 0, Math.PI * 2);
      bg.strokeStyle = innerChamfer;
      bg.lineWidth = bezelW * 0.34;
      bg.stroke();

      // 2. Clip Dial Interior
      bg.save();
      bg.beginPath();
      bg.arc(cx, cy, dialR, 0, Math.PI * 2);
      bg.clip();

      // Deep sunburst metallic dial backdrop
      const dialGrad = bg.createRadialGradient(
        cx - dialR * 0.18,
        cy - dialR * 0.22,
        dialR * 0.06,
        cx,
        cy,
        dialR * 1.05,
      );
      dialGrad.addColorStop(0, mixHex(p.accent, '#1B1F34', 0.72));
      dialGrad.addColorStop(0.45, p.dialCore);
      dialGrad.addColorStop(0.82, p.dialMid);
      dialGrad.addColorStop(1, p.dialRim);
      bg.fillStyle = dialGrad;
      bg.fillRect(cx - dialR, cy - dialR, dialR * 2, dialR * 2);

      // Subtle rotating sunburst light wedges (authentic luxury dial sheen)
      bg.save();
      bg.translate(cx, cy);
      bg.rotate(Math.sin(s.shimmerPhase * 0.35) * 0.08);
      for (let i = 0; i < 4; i++) {
        const a0 = i * (Math.PI / 2) + 0.25;
        bg.beginPath();
        bg.moveTo(0, 0);
        bg.arc(0, 0, dialR * 1.1, a0, a0 + 0.48);
        bg.closePath();
        const wedgeGrad = bg.createRadialGradient(0, 0, 2, 0, 0, dialR);
        wedgeGrad.addColorStop(0, 'rgba(255,255,255,0.0)');
        wedgeGrad.addColorStop(0.55, hexToRgba(p.soft, i % 2 === 0 ? 0.09 : 0.04));
        wedgeGrad.addColorStop(1, 'rgba(255,255,255,0.0)');
        bg.fillStyle = wedgeGrad;
        bg.fill();
      }

      // Gently sloshing liquid crescent tint at the bottom inside the crystal dome
      bg.beginPath();
      const liqTop = dialR * 0.36;
      bg.moveTo(-dialR - 6, dialR + 6);
      for (let x = -dialR - 4; x <= dialR + 4; x += 6) {
        const y =
          liqTop +
          Math.sin((x / dialR) * 2.5 + s.shimmerPhase * 1.6) * (dialR * 0.065) +
          s.ripple.x * (dialR * 0.12) * Math.sin(x * 0.08);
        bg.lineTo(x, y);
      }
      bg.lineTo(dialR + 6, dialR + 6);
      bg.closePath();
      const liqTint = bg.createLinearGradient(0, liqTop, 0, dialR);
      liqTint.addColorStop(0, hexToRgba(p.accent, 0.22));
      liqTint.addColorStop(1, hexToRgba(p.accent, 0.05));
      bg.fillStyle = liqTint;
      bg.fill();

      // Subtle glossy liquid shimmer meniscus curve
      bg.beginPath();
      for (let x = -dialR + 4; x <= dialR - 4; x += 5) {
        const y =
          liqTop +
          Math.sin((x / dialR) * 2.5 + s.shimmerPhase * 1.6) * (dialR * 0.065) +
          s.ripple.x * (dialR * 0.12) * Math.sin(x * 0.08);
        if (x === -dialR + 4) bg.moveTo(x, y);
        else bg.lineTo(x, y);
      }
      bg.strokeStyle = hexToRgba(p.soft, 0.26);
      bg.lineWidth = 1.2 * unit;
      bg.stroke();

      // Expanding liquid chime ripple when striking midnight or tapped
      if (s.rippleProgress < 1) {
        const rr = dialR * (0.1 + s.rippleProgress * 0.92);
        const ra = (1 - s.rippleProgress) * 0.55;
        bg.beginPath();
        bg.arc(0, 0, rr, 0, Math.PI * 2);
        bg.strokeStyle = hexToRgba(isGrandHour ? p.gold : p.soft, ra);
        bg.lineWidth = (2.6 - s.rippleProgress * 1.6) * unit;
        bg.stroke();
      }

      // Inner subtle chapter ring
      bg.beginPath();
      bg.arc(0, 0, dialR * 0.89, 0, Math.PI * 2);
      bg.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      bg.lineWidth = 0.85 * unit;
      bg.stroke();

      // 60 crisp minute track ticks + 12 bold hour indices
      for (let i = 0; i < 60; i++) {
        const isHour = i % 5 === 0;
        const isCardinal = i % 15 === 0;
        const a = (i * Math.PI) / 30;
        bg.save();
        bg.rotate(a);

        if (i === 0) {
          // Double gilded 12 o'clock baton
          for (const dx of [-2.4 * unit, 2.4 * unit]) {
            bg.fillStyle = p.goldLight;
            bg.fillRect(dx - 1.3 * unit, -dialR * 0.9, 2.6 * unit, dialR * 0.17);
            bg.strokeStyle = p.gold;
            bg.lineWidth = 0.6 * unit;
            bg.strokeRect(dx - 1.3 * unit, -dialR * 0.9, 2.6 * unit, dialR * 0.17);
          }
        } else if (isHour) {
          const w = (isCardinal ? 2.8 : 2.1) * unit;
          const len = dialR * (isCardinal ? 0.145 : 0.115);
          bg.fillStyle = isGrandHour ? p.goldLight : 'rgba(248, 250, 252, 0.9)';
          bg.fillRect(-w / 2, -dialR * 0.9, w, len);
        } else {
          bg.fillStyle = 'rgba(255, 255, 255, 0.34)';
          bg.fillRect(-0.5 * unit, -dialR * 0.9, 1 * unit, dialR * 0.045);
        }
        bg.restore();
      }

      // Engraved cardinal numerals (12, 3, 6, 9)
      bg.font = `600 ${11.5 * unit}px "Cormorant Garamond", Georgia, serif`;
      bg.textAlign = 'center';
      bg.textBaseline = 'middle';
      bg.fillStyle = isGrandHour ? p.goldLight : 'rgba(248, 250, 252, 0.88)';
      bg.fillText('12', 0, -dialR * 0.6);
      bg.fillStyle = 'rgba(248, 250, 252, 0.72)';
      bg.fillText('3', dialR * 0.66, 0.5 * unit);
      bg.fillText('6', 0, dialR * 0.66);
      bg.fillText('9', -dialR * 0.66, 0.5 * unit);

      // Subtle tiny crown/time signature below 12
      bg.font = `600 ${5.6 * unit}px "JetBrains Mono", monospace`;
      bg.fillStyle = hexToRgba(p.gold, 0.82);
      bg.fillText('IST', 0, dialR * 0.34);

      // 3. Real Faceted Dauphine Watch Hands
      const curHourAngle = anglesRef.current.hour + s.strikeHour.x;
      const curMinuteAngle = anglesRef.current.minute + s.strikeMinute.x;
      const curSecondAngle = s.secondSweep.x + Math.sin(s.shimmerPhase * 0.8) * 0.008;

      drawDauphineHand(
        bg,
        curHourAngle,
        dialR * 0.49,
        dialR * 0.14,
        4.4 * unit,
        isGrandHour ? '#FEF3C7' : '#FFFFFF',
        isGrandHour ? '#D97706' : '#CBD5E1',
        hexToRgba(p.goldLight, 0.85),
        0.48,
      );

      drawDauphineHand(
        bg,
        curMinuteAngle,
        dialR * 0.74,
        dialR * 0.16,
        3.2 * unit,
        '#FFFFFF',
        '#94A3B8',
        'rgba(255, 255, 255, 0.92)',
        0.46,
      );

      // Ultra-slim accent sweeping second hand with counterbalance ring
      bg.save();
      bg.rotate(curSecondAngle);
      bg.save();
      bg.translate(1.4, 2.2);
      bg.beginPath();
      bg.moveTo(0, -dialR * 0.83);
      bg.lineTo(0, dialR * 0.24);
      bg.strokeStyle = 'rgba(0,0,0,0.42)';
      bg.lineWidth = 1.6 * unit;
      bg.stroke();
      bg.restore();

      bg.beginPath();
      bg.moveTo(0, -dialR * 0.83);
      bg.lineTo(0, dialR * 0.24);
      bg.strokeStyle = p.accent;
      bg.lineWidth = 1.45 * unit;
      bg.lineCap = 'round';
      bg.stroke();

      // Luminous lollipop tip on second hand
      bg.beginPath();
      bg.arc(0, -dialR * 0.64, 2.6 * unit, 0, Math.PI * 2);
      bg.fillStyle = p.soft;
      bg.fill();
      bg.strokeStyle = p.accent;
      bg.lineWidth = 0.9 * unit;
      bg.stroke();

      // Counterweight circle
      bg.beginPath();
      bg.arc(0, dialR * 0.24, 2.4 * unit, 0, Math.PI * 2);
      bg.fillStyle = p.accent;
      bg.fill();
      bg.restore();

      // Machined Center Pinion Cap with Jewel Center
      bg.beginPath();
      bg.arc(0, 0, 5.2 * unit, 0, Math.PI * 2);
      bg.fillStyle = isGrandHour ? p.gold : '#E2E8F0';
      bg.fill();
      bg.beginPath();
      bg.arc(0, 0, 3.2 * unit, 0, Math.PI * 2);
      bg.fillStyle = p.accent;
      bg.fill();
      bg.beginPath();
      bg.arc(-0.9 * unit, -0.9 * unit, 1.05 * unit, 0, Math.PI * 2);
      bg.fillStyle = 'rgba(255,255,255,0.85)';
      bg.fill();

      bg.restore(); // dial center translate

      // Inner crystal vignette giving depth beneath domed glass
      const innerShadow = bg.createRadialGradient(
        cx,
        cy,
        dialR * 0.62,
        cx,
        cy,
        dialR,
      );
      innerShadow.addColorStop(0, 'rgba(0,0,0,0)');
      innerShadow.addColorStop(1, 'rgba(0,0,0,0.48)');
      bg.fillStyle = innerShadow;
      bg.fillRect(cx - dialR, cy - dialR, dialR * 2, dialR * 2);

      // Curved watch-crystal specular dome sheen (top-left arc)
      bg.beginPath();
      bg.ellipse(
        cx - dialR * 0.22,
        cy - dialR * 0.42,
        dialR * 0.56,
        dialR * 0.22,
        -0.42,
        0,
        Math.PI * 2,
      );
      const specGrad = bg.createLinearGradient(
        cx - dialR * 0.5,
        cy - dialR * 0.72,
        cx + dialR * 0.1,
        cy - dialR * 0.15,
      );
      specGrad.addColorStop(0, 'rgba(255,255,255,0.34)');
      specGrad.addColorStop(1, 'rgba(255,255,255,0.0)');
      bg.fillStyle = specGrad;
      bg.fill();

      bg.restore(); // dial clip
      bg.restore();

      // 4. WebGL2 Refractive Liquid Crystal Dome Lens
      const pressBoost = saturate(s.press.x);
      const designR = DESIGN_SIZE * 0.48;
      const stretchX = 1 + s.hx.x * 0.045 + pressBoost * 0.065;
      const stretchY = 1 + s.hy.x * 0.045 + pressBoost * 0.065;

      return {
        x: MARGIN + DESIGN_SIZE / 2,
        y: MARGIN + DESIGN_SIZE / 2,
        hx: designR,
        hy: designR,
        radius: designR,
        bevel: 34,
        refract: lerp(24, 38, Math.max(saturate(s.hx.x), pressBoost)),
        mag: 0.08 + pressBoost * 0.06,
        disp: 0.24,
        blurCenter: 0.04,
        blurEdge: 1.8,
        frost: 0.015 * (1 - pressBoost),
        rim: lerp(0.72, 0.94, Math.max(saturate(s.hx.x), pressBoost)),
        caustic: 0.18,
        inner: 0.1,
        topRefl: 0.42,
        shadowOpacity: 0.24,
        shadowSoftness: 30,
        shadowOffset: 16,
        stretchX,
        stretchY,
        shiftX: 0,
        frostCenter: p.frostCenter,
        frostEdge: p.frostEdge,
      };
    },
  });

  useEffect(() => {
    invalidate();
  }, [fontsReady, measuredSize, targetIsoIst, accentColor, isGrandHour, invalidate]);

  const handleClockPress = () => {
    const s = sim.current;
    s.rippleProgress = 0;
    s.ripple.v += 5.5;
    s.secondSweep.v += 4.2;
    s.hx.v += 1.6;
    s.hy.v -= 1.3;
    invalidate();
    onTap?.();
  };

  return (
    <button
      ref={boxRef}
      type="button"
      onPointerEnter={() => {
        sim.current.hover = true;
        invalidate();
      }}
      onPointerLeave={() => {
        sim.current.hover = false;
        sim.current.pressed = false;
        invalidate();
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        sim.current.pressed = true;
        invalidate();
        handleClockPress();
      }}
      onPointerUp={() => {
        sim.current.pressed = false;
        invalidate();
      }}
      onPointerCancel={() => {
        sim.current.pressed = false;
        invalidate();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClockPress();
        }
      }}
      aria-label="Midnight liquid glass analog clock — tap to chime"
      className="relative w-36 h-36 sm:w-44 sm:h-44 rounded-full cursor-pointer select-none touch-manipulation outline-none [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
    >
      {/* Crisp CSS fallback while WebGL2 loads */}
      <div
        aria-hidden="true"
        className="absolute inset-1 rounded-full border-4 flex items-center justify-center shadow-[0_14px_38px_rgba(0,0,0,0.6)]"
        style={{
          backgroundColor: palette.dialCore,
          borderColor: isGrandHour ? palette.gold : palette.soft,
        }}
      >
        <span className="font-serif-card text-xl font-bold text-white/90">12</span>
      </div>

      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute z-10"
        style={{
          left: -MARGIN * unit,
          top: -MARGIN * unit,
          width: (DESIGN_SIZE + MARGIN * 2) * unit,
          height: (DESIGN_SIZE + MARGIN * 2) * unit,
        }}
      />
    </button>
  );
}
