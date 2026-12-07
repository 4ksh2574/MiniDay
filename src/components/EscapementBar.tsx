interface EscapementBarProps {
  isEvenSecond: boolean;
  istClockString: string;
  localClockString: string;
  localTzName: string;
  soundActive: boolean;
}

export function EscapementBar({
  isEvenSecond,
  istClockString,
  localClockString,
  localTzName,
  soundActive,
}: EscapementBarProps) {
  return (
    <div className="w-full max-w-3xl mx-auto mt-8 pt-6 border-t border-[#EAD9CF] dark:border-[#362745] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs sm:text-sm text-[#6E5462] dark:text-[#C5B0C9]">
      {/* Synchronized Mechanical Escapement Beat */}
      <div className="flex items-center gap-3">
        <div
          aria-hidden="true"
          className="relative w-12 h-7 flex items-center justify-center rounded-lg bg-[#F5E9E2] dark:bg-[#261B31] border border-[#E5D3C8] dark:border-[#3E2E4E]"
        >
          {/* Pivot pin */}
          <span className="w-1.5 h-1.5 rounded-full bg-[#D94E67] dark:bg-[#FF9BB0] z-10" />
          {/* Swinging balance arm synced to exact second parity */}
          <span
            className="absolute bottom-1 w-0.5 h-4 bg-[#36222C] dark:bg-[#FDF2EC] origin-top transition-transform duration-150 ease-out"
            style={{
              top: '13px',
              transform: isEvenSecond ? 'rotate(-24deg)' : 'rotate(24deg)',
            }}
          />
        </div>
        <div className="flex items-center gap-2 whitespace-nowrap">
          <span className="font-medium text-[#36222C] dark:text-[#FDF2EC]">
            {isEvenSecond ? 'Tick' : 'Tock'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{soundActive ? 'Click audio active' : 'Audio muted'}</span>
        </div>
      </div>

      {/* Live Clock Readouts */}
      <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-3 gap-y-1">
        <span className="font-mono-tabular text-[#36222C] dark:text-[#FDF2EC] font-medium">
          {istClockString} IST
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono-tabular">
          {localClockString} ({localTzName})
        </span>
      </div>
    </div>
  );
}
