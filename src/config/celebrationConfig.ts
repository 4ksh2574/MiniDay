export const SETTINGS_COLLECTION = 'settings';
export const CELEBRATION_DOC_ID = 'celebration';
export const CELEBRATION_DOC_PATH = `${SETTINGS_COLLECTION}/${CELEBRATION_DOC_ID}`;
export const PUBLISH_TOKEN_PATH = 'publishTokens/celebration';
export const EDITOR_PASSCODE = '2574';

export const CELEBRATION_LIMITS = {
  occasionNameMax: 60,
  shortBadgeMax: 16,
  editionLabelMax: 80,
  introHeadlineMax: 100,
  introSubtitleMax: 180,
  cardCoverSubtitleMax: 180,
  cardGreetingTitleMax: 100,
  cardMessageMax: 1500,
  cardSignOffMax: 120,
  cardHighlightNoteMax: 240,
  imageDataMax: 200000,
  clockOffsetXMin: -35,
  clockOffsetXMax: 35,
  clockOffsetYMin: -35,
  clockOffsetYMax: 35,
} as const;

export const IST_ISO_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+05:30$/;

export const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

export interface CelebrationConfig {
  targetIsoIst: string;
  occasionName: string;
  shortBadge: string;
  editionLabel: string;
  introHeadline: string;
  introSubtitle: string;
  cardCoverSubtitle: string;
  cardGreetingTitle: string;
  cardMessage: string;
  cardSignOff: string;
  cardHighlightNote: string;
  accentColor: string;
  clockBgColor: string;
  clockBgImage: string;
  finalCardImage: string;
  clockOffsetX: number;
  clockOffsetY: number;
}

export const DEFAULT_CELEBRATION_CONFIG: CelebrationConfig = {
  targetIsoIst: '2027-03-20T00:00:00+05:30',
  occasionName: 'Vaishnavi Day',
  shortBadge: 'MAR 20',
  editionLabel: 'March 20, 2027 · Special Edition',
  introHeadline: 'Happy Vaishnavi Day to You! 💓',
  introSubtitle: 'Tap below to launch the birthday celebration.',
  cardCoverSubtitle:
    'A special Liquid Glass keepsake celebration card crafted just for today.',
  cardGreetingTitle: 'Happyyyy Birthdayyyyy Vaishnavi! 🎀✨',
  cardMessage: [
    'Wishing you a day filled with the biggest smiles, sweetest surprises, endless laughter, and all the happiness you deserve! May this new chapter bring you countless little reasons to smile and beautiful memories to cherish.',
    'Stay the adorable, wonderful person you are. Keep shining, keep smiling, and never lose that little spark that makes you you. 🥹💗',
    'Have the most magical birthday everrrr!!',
  ].join('\n\n'),
  cardSignOff: 'Lots of happiness, today and always! 🌷cutie',
  cardHighlightNote:
    'Celebrating you on March 20—may every chapter ahead bring magic, laughter, and everything you wish for!',
  accentColor: '#EF4444',
  clockBgColor: '#0B0D13',
  clockBgImage: '',
  finalCardImage: '',
  clockOffsetX: 0,
  clockOffsetY: 0,
};

export function normalizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (HEX_COLOR_PATTERN.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return fallback;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHexColor(hex, '#EF4444').slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  const clamped = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const t = Math.max(0, Math.min(1, weightB));
  const r = Math.round(a.r * (1 - t) + b.r * t);
  const g = Math.round(a.g * (1 - t) + b.g * t);
  const bl = Math.round(a.b * (1 - t) + b.b * t);
  const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(bl)}`;
}

/** WCAG relative luminance in [0, 1]. */
export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const linearize = (channel: number) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

/** Returns crisp high-contrast ink ('#FFFFFF' or '#0B0D13') for any solid background hex. */
export function getContrastTextColor(bgHex: string): '#FFFFFF' | '#0B0D13' {
  return getRelativeLuminance(bgHex) > 0.34 ? '#0B0D13' : '#FFFFFF';
}

export function getSoftAccentHex(accentHex: string): string {
  return mixHex(accentHex, '#FFFFFF', 0.56);
}

export function getDeepAccentHex(accentHex: string): string {
  return mixHex(accentHex, '#08090E', 0.72);
}

/** Ensures accent text stays comfortably readable on light cream cardstock paper. */
export function getInkAccentForPaper(accentHex: string): string {
  const clean = normalizeHexColor(accentHex, '#EF4444');
  let lum = getRelativeLuminance(clean);
  if (lum <= 0.24) return clean;
  let darkened = clean;
  for (let i = 1; i <= 6 && lum > 0.22; i++) {
    darkened = mixHex(clean, '#1E1614', i * 0.14);
    lum = getRelativeLuminance(darkened);
  }
  return darkened;
}

export function clampClockOffset(value: unknown, min: number, max: number): number {
  const num = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(num)) return 0;
  return Math.round(Math.max(min, Math.min(max, num)) * 10) / 10;
}

export function sanitizeImageSource(
  value: unknown,
  maxLength: number = CELEBRATION_LIMITS.imageDataMax,
): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength) return '';
  if (
    /^https?:\/\/\S+$/i.test(trimmed) ||
    /^\/[^\s]*$/.test(trimmed) ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
  ) {
    return trimmed;
  }
  return '';
}

export async function compressImageFileToDataUrl(
  file: Blob,
  options?: { maxDimension?: number; maxLength?: number },
): Promise<string> {
  const maxDimension = options?.maxDimension ?? 960;
  const maxLength = options?.maxLength ?? CELEBRATION_LIMITS.imageDataMax;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image.'));
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error('Selected image has invalid dimensions.');
    }

    let scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas compression is unavailable in this browser.');
    }

    const mimeCandidates = ['image/webp', 'image/jpeg'];
    const qualitySteps = [0.84, 0.72, 0.58, 0.45, 0.34];

    for (let dimPass = 0; dimPass < 3; dimPass++) {
      const targetW = Math.max(64, Math.round(srcW * scale));
      const targetH = Math.max(64, Math.round(srcH * scale));
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      for (const mime of mimeCandidates) {
        for (const quality of qualitySteps) {
          const dataUrl = canvas.toDataURL(mime, quality);
          if (
            dataUrl.startsWith(`data:${mime};base64,`) &&
            dataUrl.length <= maxLength
          ) {
            return dataUrl;
          }
        }
      }

      scale *= 0.72;
    }

    throw new Error(
      'Image is still too large after compression. Try a smaller photo or paste an image URL.',
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function buildAutoCopyForOccasion(
  occasionName: string,
  targetIsoIst: string,
  current: CelebrationConfig,
): CelebrationConfig {
  const cleanName = occasionName.trim() || 'Celebration';
  const formatted = formatIstDisplay(targetIsoIst);
  return {
    ...current,
    occasionName: cleanName.slice(0, CELEBRATION_LIMITS.occasionNameMax),
    shortBadge: formatted.monthDayBadge.slice(0, CELEBRATION_LIMITS.shortBadgeMax),
    editionLabel: `${formatted.dateLabel} · Special Edition`.slice(
      0,
      CELEBRATION_LIMITS.editionLabelMax,
    ),
    introHeadline: `Happy ${cleanName}! ✨`.slice(
      0,
      CELEBRATION_LIMITS.introHeadlineMax,
    ),
    introSubtitle: `Tap below to start the ${cleanName} celebration.`.slice(
      0,
      CELEBRATION_LIMITS.introSubtitleMax,
    ),
    cardGreetingTitle: `Celebrating ${cleanName}! 🎉💓`.slice(
      0,
      CELEBRATION_LIMITS.cardGreetingTitleMax,
    ),
    cardHighlightNote:
      `Celebrating ${cleanName} on ${formatted.dateLabel}—may it bring magic and happiness!`.slice(
        0,
        CELEBRATION_LIMITS.cardHighlightNoteMax,
      ),
  };
}

function clampText(
  value: unknown,
  fallback: string,
  maxLength: number,
): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLength);
}

export function sanitizeCelebrationConfig(
  raw: Partial<CelebrationConfig> | Record<string, unknown>,
): CelebrationConfig {
  const targetIsoIst =
    typeof raw.targetIsoIst === 'string' &&
    IST_ISO_PATTERN.test(raw.targetIsoIst.trim()) &&
    !Number.isNaN(Date.parse(raw.targetIsoIst.trim()))
      ? raw.targetIsoIst.trim()
      : DEFAULT_CELEBRATION_CONFIG.targetIsoIst;

  return {
    targetIsoIst,
    occasionName: clampText(
      raw.occasionName,
      DEFAULT_CELEBRATION_CONFIG.occasionName,
      CELEBRATION_LIMITS.occasionNameMax,
    ),
    shortBadge: clampText(
      raw.shortBadge,
      DEFAULT_CELEBRATION_CONFIG.shortBadge,
      CELEBRATION_LIMITS.shortBadgeMax,
    ),
    editionLabel: clampText(
      raw.editionLabel,
      DEFAULT_CELEBRATION_CONFIG.editionLabel,
      CELEBRATION_LIMITS.editionLabelMax,
    ),
    introHeadline: clampText(
      raw.introHeadline,
      DEFAULT_CELEBRATION_CONFIG.introHeadline,
      CELEBRATION_LIMITS.introHeadlineMax,
    ),
    introSubtitle: clampText(
      raw.introSubtitle,
      DEFAULT_CELEBRATION_CONFIG.introSubtitle,
      CELEBRATION_LIMITS.introSubtitleMax,
    ),
    cardCoverSubtitle: clampText(
      raw.cardCoverSubtitle,
      DEFAULT_CELEBRATION_CONFIG.cardCoverSubtitle,
      CELEBRATION_LIMITS.cardCoverSubtitleMax,
    ),
    cardGreetingTitle: clampText(
      raw.cardGreetingTitle,
      DEFAULT_CELEBRATION_CONFIG.cardGreetingTitle,
      CELEBRATION_LIMITS.cardGreetingTitleMax,
    ),
    cardMessage: clampText(
      raw.cardMessage,
      DEFAULT_CELEBRATION_CONFIG.cardMessage,
      CELEBRATION_LIMITS.cardMessageMax,
    ),
    cardSignOff: clampText(
      raw.cardSignOff,
      DEFAULT_CELEBRATION_CONFIG.cardSignOff,
      CELEBRATION_LIMITS.cardSignOffMax,
    ),
    cardHighlightNote: clampText(
      raw.cardHighlightNote,
      DEFAULT_CELEBRATION_CONFIG.cardHighlightNote,
      CELEBRATION_LIMITS.cardHighlightNoteMax,
    ),
    accentColor: normalizeHexColor(
      raw.accentColor,
      DEFAULT_CELEBRATION_CONFIG.accentColor,
    ),
    clockBgColor: normalizeHexColor(
      raw.clockBgColor,
      DEFAULT_CELEBRATION_CONFIG.clockBgColor,
    ),
    clockBgImage: sanitizeImageSource(
      raw.clockBgImage,
      CELEBRATION_LIMITS.imageDataMax,
    ),
    finalCardImage: sanitizeImageSource(
      raw.finalCardImage,
      CELEBRATION_LIMITS.imageDataMax,
    ),
    clockOffsetX: clampClockOffset(
      raw.clockOffsetX,
      CELEBRATION_LIMITS.clockOffsetXMin,
      CELEBRATION_LIMITS.clockOffsetXMax,
    ),
    clockOffsetY: clampClockOffset(
      raw.clockOffsetY,
      CELEBRATION_LIMITS.clockOffsetYMin,
      CELEBRATION_LIMITS.clockOffsetYMax,
    ),
  };
}

/** Converts `YYYY-MM-DDTHH:mm:ss+05:30` to `YYYY-MM-DDTHH:mm` for datetime-local inputs. */
export function istIsoToLocalInput(istIso: string): string {
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/.exec(istIso);
  return match ? match[1] : '2027-03-20T00:00';
}

/** Converts a `YYYY-MM-DDTHH:mm` datetime-local value directly into IST ISO-8601 (`+05:30`). */
export function localInputToIstIso(localValue: string): string {
  const cleaned = localValue.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(cleaned)) {
    return `${cleaned}:00+05:30`;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(cleaned)) {
    return `${cleaned}+05:30`;
  }
  return DEFAULT_CELEBRATION_CONFIG.targetIsoIst;
}

/** Converts an epoch ms timestamp to an exact IST ISO string (`YYYY-MM-DDTHH:mm:ss+05:30`). */
export function epochMsToIstIso(epochMs: number): string {
  const istMs = epochMs + 5.5 * 60 * 60 * 1000;
  const d = new Date(istMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  const mm = pad(d.getUTCMonth() + 1);
  const dd = pad(d.getUTCDate());
  const hh = pad(d.getUTCHours());
  const mi = pad(d.getUTCMinutes());
  const ss = pad(d.getUTCSeconds());
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}+05:30`;
}

export function formatIstDisplay(istIso: string): {
  dateLabel: string;
  timeLabel: string;
  monthDayBadge: string;
  yearLabel: string;
  grandWindowLabel: string;
} {
  const epoch = Date.parse(istIso);
  if (Number.isNaN(epoch)) {
    return {
      dateLabel: 'March 20, 2027',
      timeLabel: '12:00:00 AM',
      monthDayBadge: 'MAR 20',
      yearLabel: '2027',
      grandWindowLabel: '12:00 AM – 1:00 AM IST',
    };
  }
  const startDate = new Date(epoch);
  const endDate = new Date(epoch + 60 * 60 * 1000);
  const dateLabel = startDate.toLocaleDateString('en-US', {
    timeZone: 'Asia/Kolkata',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const timeLabel = startDate.toLocaleTimeString('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  const shortStart = startDate.toLocaleTimeString('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  const shortEnd = endDate.toLocaleTimeString('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  const monthShort = startDate
    .toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata', month: 'short' })
    .toUpperCase();
  const dayNum = startDate.toLocaleDateString('en-US', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
  });
  const yearLabel = startDate.toLocaleDateString('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
  });

  return {
    dateLabel,
    timeLabel,
    monthDayBadge: `${monthShort} ${dayNum}`,
    yearLabel,
    grandWindowLabel: `${shortStart} – ${shortEnd} IST`,
  };
}
