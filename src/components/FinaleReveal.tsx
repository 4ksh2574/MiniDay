import { useState } from 'react';
import { RotateCcw, Volume2 } from 'lucide-react';

interface FinaleRevealProps {
  isPreview: boolean;
  onReplayChime: () => void;
  onBackToLive?: () => void;
}

export function FinaleReveal({
  isPreview,
  onReplayChime,
  onBackToLive,
}: FinaleRevealProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <section
      aria-label="Midnight Arrival Celebration"
      className="w-full max-w-4xl mx-auto rounded-3xl bg-[#FFFDFB] dark:bg-[#261B31] border border-[#EAD9CF] dark:border-[#3E2E4E] p-5 sm:p-8 shadow-[0_18px_40px_-16px_rgba(78,42,58,0.16)] dark:shadow-[0_18px_40px_-16px_rgba(0,0,0,0.6)]"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* 16:9 Storybook Midnight Illustration */}
        <div className="lg:col-span-7 relative rounded-2xl overflow-hidden bg-[#241A2E] border border-[#E5D3C8] dark:border-[#3E2E4E] aspect-[16/9] lg:aspect-auto lg:min-h-[280px]">
          {!imgError ? (
            <img
              src="/src/assets/images/cute_midnight_celebration_1796646511627.jpg"
              alt="Cozy pastel clock tower at midnight surrounded by sleeping clouds, golden stars, and rose-pink bunting"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#2B1F37] via-[#3A2742] to-[#23192D] text-[#FDF2EC]">
              <svg
                viewBox="0 0 64 64"
                className="w-12 h-12 mb-3 text-[#F6C46D]"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M32 4l6.8 17.2L56 28l-17.2 6.8L32 52l-6.8-17.2L8 28l17.2-6.8L32 4z" />
              </svg>
              <span className="font-display text-lg font-semibold">
                Midnight Clock Tower · 12:00 AM IST
              </span>
            </div>
          )}
        </div>

        {/* Editorial Reveal Copy & Actions */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-6 py-1">
          <div className="space-y-3">
            <p className="text-xs font-medium tracking-wide text-[#D94E67] dark:text-[#FF9BB0]">
              {isPreview
                ? 'Finale Preview · December 8, 2026'
                : 'December 8, 2026 · 12:00 AM IST'}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#36222C] dark:text-[#FDF2EC] leading-tight text-balance">
              Midnight Has Arrived!
            </h2>
            <p className="text-sm sm:text-base text-[#6A505D] dark:text-[#CFC0D4] leading-relaxed">
              The final second has flipped cleanly to zero. Welcome to December 8,
              2026 in India Standard Time—cozy lanterns lit and chimes ringing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onReplayChime}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#D94E67] hover:bg-[#C64058] dark:bg-[#FF9BB0] dark:hover:bg-[#FF859F] text-white dark:text-[#231629] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E67]"
            >
              <Volume2 className="w-4 h-4" />
              <span>Play Midnight Chime</span>
            </button>

            {isPreview && onBackToLive && (
              <button
                type="button"
                onClick={onBackToLive}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border border-[#DECBC0] dark:border-[#493759] text-[#36222C] dark:text-[#FDF2EC] hover:bg-[#F6EAE3] dark:hover:bg-[#31233E] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D94E67]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Return to Live Clock</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
