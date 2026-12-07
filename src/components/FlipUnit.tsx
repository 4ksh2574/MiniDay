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
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2; // -1 to 1
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2; // -1 to 1

    setMagnet({
      rx: -ny * 7, // tilt up/down toward pointer
      ry: nx * 8, // tilt left/right toward pointer
      tx: nx * 4, // subtle magnetic pull
      ty: ny * 4,
      hovered: true,
    });
  };

  const handlePointerLeave = () => {
    setMagnet({ rx: 0, ry: 0, tx: 0, ty: 0, hovered: false });
  };

  const digitColor = accent
    ? 'text-[#D94E67] dark:text-[#FF9BB0]'
    : 'text-[#36222C] dark:text-[#FDF2EC]';

  const cardSurfaceTop = accent
    ? 'bg-[#FFF3F5] dark:bg-[#32223E]'
    : 'bg-[#FFFDFB] dark:bg-[#2A1E36]';

  const cardSurfaceBottom = accent
    ? 'bg-[#FFE8EC] dark:bg-[#2B1D36]'
    : 'bg-[#FDF5EF] dark:bg-[#241930]';

  return (
    <div className="flex flex-col items-center gap-3 select-none">
      {/* Magnetic Hover Tilt & Scale Housing */}
      <div
        ref={cardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        aria-label={`${formatted} ${label}`}
        className="relative w-[78px] h-[96px] sm:w-[116px] sm:h-[138px] md:w-[144px] md:h-[168px] lg:w-[164px] lg:h-[192px] rounded-2xl sm:rounded-3xl p-1 sm:p-1.5 bg-[#EFE2DA] dark:bg-[#140D1B] border border-[#E2CFC4] dark:border-[#3E2E4E] shadow-[0_12px_28px_-10px_rgba(78,42,58,0.18)] dark:shadow-[0_14px_30px_-10px_rgba(0,0,0,0.55)] will-change-transform cursor-default"
        style={{
          transform: `perspective(900px) translate3d(${magnet.tx}px, ${magnet.ty}px, 0) rotateX(${magnet.rx}deg) rotateY(${magnet.ry}deg) scale(${magnet.hovered ? 1.04 : 1})`,
          transition: magnet.hovered
            ? 'transform 90ms cubic-bezier(0.16, 1, 0.3, 1)'
            : 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <div
          className="relative w-full h-full rounded-[14px] sm:rounded-[20px] overflow-hidden border border-[#E6D6CC] dark:border-[#423254]"
          style={{ perspective: '900px' }}
        >
          {/* Static Top Half: shows NEW value */}
          <div
            className={`absolute inset-x-0 top-0 h-1/2 overflow-hidden ${cardSurfaceTop} border-b border-[#E5D4CA] dark:border-[#1A1224]`}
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
              {/* Upper Flap folding down: shows PREVIOUS value */}
              <div
                key={`top-${flipKey}`}
                className={`animate-flap-top absolute inset-x-0 top-0 h-1/2 overflow-hidden ${cardSurfaceTop} border-b border-[#E5D4CA] dark:border-[#1A1224] z-10`}
              >
                <div className="w-full h-[200%] flex items-center justify-center">
                  <span
                    className={`font-display font-bold tabular-nums leading-none tracking-tight text-[44px] sm:text-[66px] md:text-[84px] lg:text-[96px] ${digitColor}`}
                  >
                    {previous}
                  </span>
                </div>
              </div>

              {/* Lower Flap unfolding into place: shows NEW value */}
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

          {/* Mechanical center seam & brass/rose-gold hinge rivets */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2px] bg-[#D9C4B8]/85 dark:bg-[#120B18]/90 z-30 pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="absolute left-1.5 sm:left-2.5 top-1/2 -translate-y-1/2 w-1.5 h-2.5 sm:w-2 sm:h-3.5 rounded-sm bg-[#D6B09A] dark:bg-[#6E567E] border border-[#BC947E] dark:border-[#8C71A0] z-40 pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="absolute right-1.5 sm:right-2.5 top-1/2 -translate-y-1/2 w-1.5 h-2.5 sm:w-2 sm:h-3.5 rounded-sm bg-[#D6B09A] dark:bg-[#6E567E] border border-[#BC947E] dark:border-[#8C71A0] z-40 pointer-events-none"
          />
        </div>
      </div>

      {/* Unboxed clean typographic unit label */}
      <span
        className={`text-xs sm:text-sm font-medium tracking-wide ${
          onPhotoBackdrop
            ? 'text-[#FFF1F5] drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]'
            : 'text-[#755A68] dark:text-[#C8B2CC]'
        }`}
      >
        {label}
      </span>
    </div>
  );
}
