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
    ? 'text-[#7B38D8] dark:text-[#CFA8FF]'
    : 'text-[#2D1A44] dark:text-[#FBF5FF]';

  const cardSurfaceTop = accent
    ? 'bg-[#F8F1FF] dark:bg-[#2F1E46]'
    : 'bg-[#FEFBFF] dark:bg-[#27193B]';

  const cardSurfaceBottom = accent
    ? 'bg-[#EFE2FF] dark:bg-[#27173D]'
    : 'bg-[#F6EEFF] dark:bg-[#211533]';

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      {/* Magnetic Hover Tilt, Scale & Specular Sheen Housing */}
      <div
        ref={cardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        aria-label={`${formatted} ${label}`}
        className="relative w-[78px] h-[96px] sm:w-[116px] sm:h-[138px] md:w-[144px] md:h-[168px] lg:w-[164px] lg:h-[192px] rounded-2xl sm:rounded-3xl p-1 sm:p-1.5 bg-[#E6D7F7] dark:bg-[#130C1E] border border-[#D4BEEF] dark:border-[#412D5E] shadow-[0_14px_32px_-10px_rgba(68,32,118,0.28)] dark:shadow-[0_14px_30px_-10px_rgba(0,0,0,0.6)] will-change-transform cursor-default"
        style={{
          transform: `perspective(900px) translate3d(${magnet.tx}px, ${magnet.ty}px, 0) rotateX(${magnet.rx}deg) rotateY(${magnet.ry}deg) scale(${magnet.hovered ? 1.045 : 1})`,
          transition: magnet.hovered
            ? 'transform 90ms cubic-bezier(0.16, 1, 0.3, 1)'
            : 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <div
          className="relative w-full h-full rounded-[14px] sm:rounded-[20px] overflow-hidden border border-[#DECFF2] dark:border-[#493468]"
          style={{ perspective: '900px' }}
        >
          {/* Static Top Half: shows NEW value */}
          <div
            className={`absolute inset-x-0 top-0 h-1/2 overflow-hidden ${cardSurfaceTop} border-b border-[#DFCEF4] dark:border-[#1A102A]`}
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
                className={`animate-flap-top absolute inset-x-0 top-0 h-1/2 overflow-hidden ${cardSurfaceTop} border-b border-[#DFCEF4] dark:border-[#1A102A] z-10`}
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

          {/* Mechanical center seam & lilac-silver hinge rivets */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2px] bg-[#CDB6EC]/85 dark:bg-[#120A1E]/90 z-30 pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="absolute left-1.5 sm:left-2.5 top-1/2 -translate-y-1/2 w-1.5 h-2.5 sm:w-2 sm:h-3.5 rounded-sm bg-[#C5A4EE] dark:bg-[#6A4C93] border border-[#A680DA] dark:border-[#8B6AB8] z-40 pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="absolute right-1.5 sm:right-2.5 top-1/2 -translate-y-1/2 w-1.5 h-2.5 sm:w-2 sm:h-3.5 rounded-sm bg-[#C5A4EE] dark:bg-[#6A4C93] border border-[#A680DA] dark:border-[#8B6AB8] z-40 pointer-events-none"
          />
        </div>
      </div>

      {/* Unboxed clean typographic unit label */}
      <span
        className={`text-xs sm:text-sm font-medium tracking-wide ${
          onPhotoBackdrop
            ? 'text-[#F3E8FF] drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]'
            : 'text-[#6D5488] dark:text-[#CBB6E4]'
        }`}
      >
        {label}
      </span>
    </div>
  );
}
