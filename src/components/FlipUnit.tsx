import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  getSoftAccentHex,
  hexToRgba,
  mixHex,
  normalizeHexColor,
} from '../config/celebrationConfig';
import { roundRect } from './liquid-glass/controls/glass/draw';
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

interface FlipUnitProps {
  value: number;
  label: string;
  accent?: boolean;
  accentColor?: string;
  onPhotoBackdrop?: boolean;
}

interface FlipPalette {
  accentHex: string;
  softHex: string;
  midHex: string;
  chamTop: string;
  chamMid: string;
  chamBot: string;
  chamberBase: string;
  frostCenter: string;
  frostEdge: string;
  fallbackBg: string;
}

function buildFlipPalette(accentColor: string): FlipPalette {
  const accentHex = normalizeHexColor(accentColor, '#EF4444');
  const softHex = getSoftAccentHex(accentHex);
  const midHex = mixHex(accentHex, '#FFFFFF', 0.25);
  return {
    accentHex,
    softHex,
    midHex,
    chamTop: hexToRgba(mixHex(accentHex, '#08090E', 0.64), 0.92),
    chamMid: hexToRgba(mixHex(accentHex, '#08090E', 0.74), 0.94),
    chamBot: hexToRgba(mixHex(accentHex, '#08090E', 0.84), 0.96),
    chamberBase: hexToRgba(mixHex(accentHex, '#08090E', 0.84), 0.82),
    frostCenter: mixHex(accentHex, '#08090E', 0.72),
    frostEdge: mixHex(accentHex, '#08090E', 0.82),
    fallbackBg: hexToRgba(mixHex(accentHex, '#08090E', 0.78), 0.88),
  };
}

const DESIGN_H = 192;
const MARGIN = { x: 40, top: 30, bottom: 54 };

function formatTwoDigits(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function drawDigitHalf(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  w: number,
  h: number,
  half: 'top' | 'bottom',
  scaleY: number,
  fontSize: number,
  accent: boolean,
  shadeAlpha: number,
  palette: FlipPalette,
) {
  ctx.save();
  if (half === 'top') {
    ctx.beginPath();
    ctx.rect(cx - w / 2, cy - h / 2, w, h / 2);
    ctx.clip();
  } else {
    ctx.beginPath();
    ctx.rect(cx - w / 2, cy, w, h / 2);
    ctx.clip();
  }

  ctx.translate(cx, cy);
  ctx.scale(1, Math.max(0.001, scaleY));

  // Subtle internal glass plate gradient per half
  const halfGrad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  if (accent) {
    halfGrad.addColorStop(0, palette.chamTop);
    halfGrad.addColorStop(0.5, palette.chamMid);
    halfGrad.addColorStop(1, palette.chamBot);
  } else {
    halfGrad.addColorStop(0, 'rgba(34, 36, 52, 0.9)');
    halfGrad.addColorStop(0.5, 'rgba(22, 24, 36, 0.94)');
    halfGrad.addColorStop(1, 'rgba(14, 15, 24, 0.96)');
  }
  ctx.fillStyle = halfGrad;
  ctx.fillRect(-w / 2, half === 'top' ? -h / 2 : 0, w, h / 2);

  // Subtle accent ambient glow inside the glass chamber
  const glow = ctx.createRadialGradient(0, 0, w * 0.05, 0, 0, w * 0.72);
  glow.addColorStop(
    0,
    hexToRgba(palette.accentHex, accent ? 0.32 : 0.14),
  );
  glow.addColorStop(1, hexToRgba(palette.accentHex, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(-w / 2, half === 'top' ? -h / 2 : 0, w, h / 2);

  // Bold split-flap numerals in Fredoka
  ctx.font = `700 ${fontSize}px Fredoka, "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Soft depth drop behind digits
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fillText(text, 0, fontSize * 0.045);

  const digitGrad = ctx.createLinearGradient(0, -fontSize * 0.48, 0, fontSize * 0.48);
  if (accent) {
    digitGrad.addColorStop(0, mixHex(palette.accentHex, '#FFFFFF', 0.84));
    digitGrad.addColorStop(0.55, palette.softHex);
    digitGrad.addColorStop(1, palette.midHex);
  } else {
    digitGrad.addColorStop(0, '#FFFFFF');
    digitGrad.addColorStop(0.65, '#F1F5F9');
    digitGrad.addColorStop(1, '#CBD5E1');
  }
  ctx.fillStyle = digitGrad;
  ctx.fillText(text, 0, fontSize * 0.02);

  if (shadeAlpha > 0.005) {
    ctx.fillStyle = `rgba(0, 0, 0, ${shadeAlpha})`;
    ctx.fillRect(-w / 2, half === 'top' ? -h / 2 : 0, w, h / 2);
  }

  ctx.restore();
}

export const FlipUnit = memo(function FlipUnit({
  value,
  label,
  accent = false,
  accentColor = '#EF4444',
  onPhotoBackdrop = false,
}: FlipUnitProps) {
  const formatted = formatTwoDigits(value);
  const [boxRef, boxSize] = useElementSize<HTMLDivElement>();
  const [fontsReady, setFontsReady] = useState(false);

  const palette = useMemo(() => buildFlipPalette(accentColor), [accentColor]);
  const paletteRef = useRef(palette);
  paletteRef.current = palette;

  const sim = useRef({
    current: formatted,
    previous: formatted,
    flip: 1, // 1 = settled, 0..1 = folding transition
    hover: false,
    pressed: false,
    hx: { x: 0, v: 0 } as Spring,
    hy: { x: 0, v: 0 } as Spring,
    press: { x: 0, v: 0 } as Spring,
    impact: { x: 0, v: 0 } as Spring,
  });

  // Trigger split-flap flip & subtle liquid bounce when digits change
  useEffect(() => {
    const s = sim.current;
    if (s.current !== formatted) {
      s.previous = s.current;
      s.current = formatted;
      s.flip = 0;
      s.impact.v = Math.min(s.impact.v + 2.4, 5.2);
    }
  }, [formatted]);

  // Repaint once Fredoka webfont loads so Canvas2D uses exact display typography
  useEffect(() => {
    let active = true;
    document.fonts?.ready.then(() => {
      if (active) setFontsReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const measuredW = boxSize.width > 0 ? boxSize.width : 164;
  const measuredH = boxSize.height > 0 ? boxSize.height : 192;
  const unit = measuredH / DESIGN_H;
  const designW = measuredW / unit;
  const designH = DESIGN_H;

  const { canvasRef, invalidate } = useGlassCanvas({
    width: (designW + MARGIN.x * 2) * unit,
    height: (designH + MARGIN.top + MARGIN.bottom) * unit,
    unit,
    cursorLight: true,
    step(dt, reduced) {
      const s = sim.current;
      if (reduced) {
        s.flip = 1;
        s.hx = { x: 0, v: 0 };
        s.hy = { x: 0, v: 0 };
        s.press = { x: s.pressed ? 1 : 0, v: 0 };
        s.impact = { x: 0, v: 0 };
        return false;
      }

      let moving = false;

      if (s.flip < 1) {
        s.flip = Math.min(1, s.flip + dt / 0.36);
        if (s.flip < 1) moving = true;
      }

      const hoverTarget = s.hover ? 1 : 0;
      const a = stepSpring(s.hx, hoverTarget, HOVER_X.omega, HOVER_X.zeta, dt);
      const b = stepSpring(s.hy, hoverTarget, HOVER_Y.omega, HOVER_Y.zeta, dt);
      const c = stepSpring(s.press, s.pressed ? 1 : 0, PRESS.omega, PRESS.zeta, dt);
      const d = stepSpring(s.impact, 0, 15, 0.62, dt);

      return moving || a || b || c || d;
    },
    draw(bg): LensState {
      const s = sim.current;
      const p = paletteRef.current;
      const w = measuredW;
      const h = measuredH;
      const x = MARGIN.x * unit;
      const y = MARGIN.top * unit;
      const cx = x + w / 2;
      const cy = y + h / 2;
      const radiusPx = Math.min(26 * unit, w * 0.19);
      const fontSize = h * 0.52;

      // 1. Paint split-flap backing & digits inside rounded glass tile area on `bg`
      bg.save();
      roundRect(bg, x, y, w, h, radiusPx);
      bg.clip();

      // Base glass chamber fill (slightly translucent so uSurface blends naturally)
      bg.fillStyle = accent ? p.chamberBase : 'rgba(15, 17, 27, 0.8)';
      bg.fillRect(x, y, w, h);

      const t = s.flip;
      if (t >= 1) {
        drawDigitHalf(bg, s.current, cx, cy, w, h, 'top', 1, fontSize, accent, 0, p);
        drawDigitHalf(bg, s.current, cx, cy, w, h, 'bottom', 1, fontSize, accent, 0, p);
      } else if (t < 0.5) {
        const u = t / 0.5;
        const eased = u * u * (0.42 + 0.58 * u);
        const foldRatio = Math.cos(eased * (Math.PI / 2));
        // Static new top revealed underneath with subtle receding shadow
        drawDigitHalf(
          bg,
          s.current,
          cx,
          cy,
          w,
          h,
          'top',
          1,
          fontSize,
          accent,
          (1 - eased) * 0.24,
          p,
        );
        // Static old bottom waiting
        drawDigitHalf(bg, s.previous, cx, cy, w, h, 'bottom', 1, fontSize, accent, 0, p);
        // Folding old top flap with gravity-assisted fall
        drawDigitHalf(
          bg,
          s.previous,
          cx,
          cy,
          w,
          h,
          'top',
          foldRatio,
          fontSize,
          accent,
          (1 - foldRatio) * 0.34,
          p,
        );
      } else {
        const u = (t - 0.5) / 0.5;
        const eased = 1 - Math.pow(1 - u, 2.55);
        const unfoldRatio = Math.cos((1 - eased) * (Math.PI / 2));
        // Static new top
        drawDigitHalf(bg, s.current, cx, cy, w, h, 'top', 1, fontSize, accent, 0, p);
        // Static old bottom deepening in shadow as new flap settles over it
        drawDigitHalf(
          bg,
          s.previous,
          cx,
          cy,
          w,
          h,
          'bottom',
          1,
          fontSize,
          accent,
          lerp(0.14, 0.38, eased),
          p,
        );
        // Unfolding new bottom flap with soft deceleration
        drawDigitHalf(
          bg,
          s.current,
          cx,
          cy,
          w,
          h,
          'bottom',
          unfoldRatio,
          fontSize,
          accent,
          (1 - unfoldRatio) * 0.26,
          p,
        );
      }

      // Inner prismatic bevel ring (refracts brightly through the WebGL2 lens bevel)
      roundRect(
        bg,
        x + 2 * unit,
        y + 2 * unit,
        w - 4 * unit,
        h - 4 * unit,
        Math.max(4, radiusPx - 2 * unit),
      );
      bg.strokeStyle = accent
        ? hexToRgba(p.midHex, 0.65)
        : 'rgba(255, 255, 255, 0.28)';
      bg.lineWidth = 2.6 * unit;
      bg.stroke();

      // Mechanical center split seam
      bg.fillStyle = 'rgba(6, 7, 11, 0.85)';
      bg.fillRect(x, cy - 1.2 * unit, w, 2.4 * unit);
      bg.fillStyle = 'rgba(255, 255, 255, 0.12)';
      bg.fillRect(x, cy + 1.1 * unit, w, 0.9 * unit);

      // Left & right accent hinge clasps
      const rivetW = 6.5 * unit;
      const rivetH = 12 * unit;
      const rivetInset = 7 * unit;
      for (const rx of [x + rivetInset, x + w - rivetInset - rivetW]) {
        roundRect(bg, rx, cy - rivetH / 2, rivetW, rivetH, 2.2 * unit);
        bg.fillStyle = p.accentHex;
        bg.fill();
        bg.strokeStyle = p.softHex;
        bg.lineWidth = 0.9 * unit;
        bg.stroke();
      }

      bg.restore();

      // 2. Return the Liquid Glass lens covering the clock card with bevel refraction + spring swell
      const pressBoost = saturate(s.press.x);
      const impactScale = 1 + s.impact.x * 0.018;
      const stretchX = (1 + s.hx.x * 0.032 + pressBoost * 0.045) * impactScale;
      const stretchY = (1 + s.hy.x * 0.028 + pressBoost * 0.04) * impactScale;
      const lensScale = 1 + Math.max(s.hx.x, pressBoost) * 0.02;

      return {
        x: MARGIN.x + designW / 2,
        y: MARGIN.top + designH / 2,
        hx: (designW / 2) * lensScale,
        hy: (designH / 2) * lensScale,
        radius: Math.min(26, designW * 0.19),
        bevel: 28,
        refract: lerp(22, 32, Math.max(saturate(s.hx.x), pressBoost)),
        mag: 0.035 * pressBoost,
        disp: 0.18,
        blurCenter: 0.06,
        blurEdge: 1.9,
        frost: 0.03 * (1 - pressBoost),
        rim: lerp(0.62, 0.82, Math.max(saturate(s.hx.x), pressBoost)),
        caustic: 0.12,
        inner: 0.11,
        topRefl: 0.3,
        shadowOpacity: 0.16,
        shadowSoftness: 30,
        shadowOffset: 16,
        stretchX,
        stretchY,
        shiftX: 0,
        frostCenter: accent ? p.frostCenter : '#1b1d29',
        frostEdge: accent ? p.frostEdge : '#11121a',
      };
    },
  });

  // Trigger a redraw when webfont resolves, dimensions change, or accentColor updates
  useEffect(() => {
    invalidate();
  }, [fontsReady, measuredW, measuredH, formatted, accent, accentColor, invalidate]);

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      {/* Liquid Glass WebGL2 Clock Tile */}
      <div
        ref={boxRef}
        role="group"
        aria-label={`${formatted} ${label}`}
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
        }}
        onPointerUp={() => {
          sim.current.pressed = false;
          invalidate();
        }}
        onPointerCancel={() => {
          sim.current.pressed = false;
          invalidate();
        }}
        className="relative w-[78px] h-[96px] sm:w-[116px] sm:h-[138px] md:w-[144px] md:h-[168px] lg:w-[164px] lg:h-[192px] rounded-2xl sm:rounded-3xl cursor-default touch-manipulation"
      >
        {/* Seamless glass fallback if WebGL2 isn't mounted yet */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-0 rounded-2xl sm:rounded-3xl flex items-center justify-center border"
          style={
            accent
              ? {
                  backgroundColor: palette.fallbackBg,
                  borderColor: hexToRgba(palette.midHex, 0.35),
                }
              : {
                  backgroundColor: 'rgba(18, 20, 31, 0.88)',
                  borderColor: 'rgba(255, 255, 255, 0.15)',
                }
          }
        >
          <span
            className="font-display font-bold tabular-nums leading-none tracking-tight text-[44px] sm:text-[66px] md:text-[84px] lg:text-[96px]"
            style={{ color: accent ? palette.softHex : '#FFFFFF' }}
          >
            {formatted}
          </span>
        </div>

        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute z-10"
          style={{
            left: -MARGIN.x * unit,
            top: -MARGIN.top * unit,
            width: (designW + MARGIN.x * 2) * unit,
            height: (designH + MARGIN.top + MARGIN.bottom) * unit,
          }}
        />
      </div>

      {/* Unboxed clean typographic unit label */}
      <span
        className="text-xs sm:text-sm font-medium tracking-wide drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]"
        style={{
          color: onPhotoBackdrop
            ? mixHex(palette.accentHex, '#FFFFFF', 0.82)
            : '#94A3B8',
        }}
      >
        {label}
      </span>
    </div>
  );
});
