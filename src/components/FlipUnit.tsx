import { PointerEvent, useEffect, useRef, useState } from 'react';

interface FlipUnitProps {
  value: number;
  label: string;
  accent?: boolean;
  onPhotoBackdrop?: boolean;
}

function formatTwoDigits(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export function FlipUnit({
  value,
  label,
  accent = false,
  onPhotoBackdrop = false,
}: FlipUnitProps) {
  const formatted = formatTwoDigits(value);
  const [current, setCurrent] = useState(formatted);
  const [previous, setPrevious] = useState(formatted);
  const [flipKey, setFlipKey] = useState(0);
  const [magnet, setMagnet] = useState({
    rx: 0,
    ry: 0,
    tx: 0,
    ty: 0,
    gx: 50,
    gy: 50,
    hovered: false,
  });
  const isFirstRender = useRef(true);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      setCurrent(formatted);
      setPrevious(formatted);
      return;
    }

    if (formatted !== current) {
      setPrevious(current);
      setCurrent(formatted);
      setFlipKey((k) => k + 1);
    }
  }, [formatted, current]);

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = cardRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width; // 0 to 1
    const py = (e.clientY - rect.top) / rect.height; // 0 to 1
    const nx = (px - 0.5) * 2; // -1 to 1
    const ny = (py - 0.5) * 2; // -1 to 1

    setMagnet({
      rx: -ny * 7,
      ry: nx * 8,
      tx: nx * 4,
      ty: ny * 4,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
      hovered: true,
    });
  };

  const handlePointerLeave = () => {
    setMagnet({
      rx: 0,
      ry: 0,
      tx: 0,
      ty: 0,
      gx: 50,
      gy: 50,
      hovered: false,
    });
  };

  const digitColor = accent
    ? 'text-[#DC2626] dark:text-[#F87171]'
    : 'text-[#0F172A] dark:text-[#F8FAFC]';

  const cardSurfaceTop = accent
    ? 'bg-[#FEF2F2] dark:bg-[#2E1318]'
    : 'bg-[#FFFFFF] dark:bg-[#171923]';

  const cardSurfaceBottom = accent
    ? 'bg-[#FEE2E2] dark:bg-[#261014]'
    : 'bg-[#F1F5F9] dark:bg-[#12141D]';

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      {/* Magnetic Hover Tilt, Scale & Specular Sheen Housing */}
      <div
        ref={cardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        aria-label={`${formatted} ${label}`}
        className="relative w-[78px] h-[96px] sm:w-[116px] sm:h-[138px] md:w-[144px] md:h-[168px] lg:w-[164px] lg:h-[192px] rounded-2xl sm:rounded-3xl p-1 sm:p-1.5 bg-[#E2E4EC] dark:bg-[#0D0F16] border border-[#CBD0DC] dark:border-[#2B2F3D] shadow-[0_14px_32px_-10px_rgba(220,38,38,0.28)] dark:shadow-[0_14px_30px_-10px_rgba(0,0,0,0.6)] will-change-transform cursor-default"
        style={{
          transform: `perspective(900px) translate3d(${magnet.tx}px, ${magnet.ty}px, 0) rotateX(${magnet.rx}deg) rotateY(${magnet.ry}deg) scale(${magnet.hovered ? 1.045 : 1})`,
          transition: magnet.hovered
            ? 'transform 90ms cubic-bezier(0.16, 1, 0.3, 1)'
            : 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <div
          className="relative w-full h-full rounded-[14px] sm:rounded-[20px] overflow-hidden border border-[#D4D8E3] dark:border-[#303444]"
          style={{ perspective: '900px' }}
        >
          {/* Static Top Half: shows NEW value */}
          <div
            className={`absolute inset-x-0 top-0 h-1/2 overflow-hidden ${cardSurfaceTop} border-b border-[#DCE0EA] dark:border-[#0B0D13]`}
          >
            <div className="w-full h-[200%] flex items-center justify-center">
              <span
                className={`font-display font-bold tabular-nums leading-none tracking-tight text-[44px] sm:text-[66px] md:text-[84px] lg:text-[96px] ${digitColor}`}
              >
                {current}
              </span>
            </div>
          </div>

          {/* Static Bottom Half: shows PREVIOUS value during flip, then matches */}
          <div
            className={`absolute inset-x-0 bottom-0 h-1/2 overflow-hidden ${cardSurfaceBottom}`}
          >
            <div className="w-full h-[200%] -translate-y-1/2 flex items-center justify-center">
              <span
                className={`font-display font-bold tabular-nums leading-none tracking-tight text-[44px] sm:text-[66px] md:text-[84px] lg:text-[96px] ${digitColor}`}
              >
                {flipKey > 0 ? previous : current}
              </span>
            </div>
          </div>

          {/* Animated Flaps on value transition */}
          {flipKey > 0 && (
            <>
              <div
                key={`top-${flipKey}`}
                className={`animate-flap-top absolute inset-x-0 top-0 h-1/2 overflow-hidden ${cardSurfaceTop} border-b border-[#DCE0EA] dark:border-[#0B0D13] z-10`}
              >
                <div className="w-full h-[200%] flex items-center justify-center">
                  <span
                    className={`font-display font-bold tabular-nums leading-none tracking-tight text-[44px] sm:text-[66px] md:text-[84px] lg:text-[96px] ${digitColor}`}
                  >
                    {previous}
                  </span>
                </div>
              </div>

              <div
                key={`bot-${flipKey}`}
                className={`animate-flap-bottom absolute inset-x-0 bottom-0 h-1/2 overflow-hidden ${cardSurfaceBottom} z-20`}
              >
                <div className="w-full h-[200%] -translate-y-1/2 flex items-center justify-center">
                  <span
                    className={`font-display font-bold tabular-nums leading-none tracking-tight text-[44px] sm:text-[66px] md:text-[84px] lg:text-[96px] ${digitColor}`}
                  >
                    {current}
                  </span>
                </div>
              </div>
            </>
          )}

          {/* Soft pointer-tracking ceramic sheen on hover */}
          <div
            aria-hidden="true"
            className="absolute inset-0 z-25 pointer-events-none transition-opacity duration-200"
            style={{
              opacity: magnet.hovered ? 0.45 : 0,
              background: `radial-gradient(circle at ${magnet.gx}% ${magnet.gy}%, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0) 62%)`,
            }}
          />

          {/* Mechanical center seam & brushed steel/crimson hinge rivets */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2px] bg-[#9CA3AF]/75 dark:bg-[#090B10]/90 z-30 pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="absolute left-1.5 sm:left-2.5 top-1/2 -translate-y-1/2 w-1.5 h-2.5 sm:w-2 sm:h-3.5 rounded-sm bg-[#FCA5A5] dark:bg-[#DC2626] border border-[#F87171] dark:border-[#EF4444] z-40 pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="absolute right-1.5 sm:right-2.5 top-1/2 -translate-y-1/2 w-1.5 h-2.5 sm:w-2 sm:h-3.5 rounded-sm bg-[#FCA5A5] dark:bg-[#DC2626] border border-[#F87171] dark:border-[#EF4444] z-40 pointer-events-none"
          />
        </div>
      </div>

      {/* Unboxed clean typographic unit label */}
      <span
        className={`text-xs sm:text-sm font-medium tracking-wide ${
          onPhotoBackdrop
            ? 'text-[#FEE2E2] drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]'
            : 'text-[#475569] dark:text-[#94A3B8]'
        }`}
      >
        {label}
      </span>
    </div>
  );
}
