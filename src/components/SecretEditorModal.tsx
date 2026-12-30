import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type ClipboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { createDateInputController } from '@ui-sdk/react/date-input';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  PlayIcon,
  RotateCcwIcon,
  RotateClockwiseIcon,
} from '@hugeicons/core-free-icons';
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Clock,
  Crop,
  ImagePlus,
  Move,
  Palette,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  GlassActionButton,
  GlassButton,
  GlassDateReel,
} from '@/components/liquid-glass';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { ImageEditorModal } from './ImageEditorModal';
import {
  buildAutoCopyForOccasion,
  CELEBRATION_DOC_PATH,
  CELEBRATION_LIMITS,
  clampClockOffset,
  compressImageFileToDataUrl,
  DEFAULT_CELEBRATION_CONFIG,
  EDITOR_PASSCODE,
  epochMsToIstIso,
  formatIstDisplay,
  getContrastTextColor,
  getSoftAccentHex,
  HEX_COLOR_PATTERN,
  istIsoToLocalInput,
  localInputToIstIso,
  mixHex,
  normalizeHexColor,
  PUBLISH_TOKEN_PATH,
  sanitizeCelebrationConfig,
  sanitizeImageSource,
  type CelebrationConfig,
} from '../config/celebrationConfig';

interface SecretEditorModalProps {
  open: boolean;
  config: CelebrationConfig;
  initialDraftOverride?: CelebrationConfig | null;
  unlockedPasscode: string;
  onClose: () => void;
  onStartLiveReposition: (draftConfig: CelebrationConfig) => void;
  onLaunchPreview: (previewConfig: CelebrationConfig) => void;
}

const ACCENT_SWATCHES = [
  { label: 'Crimson', hex: '#EF4444' },
  { label: 'Rose Pink', hex: '#EC4899' },
  { label: 'Violet', hex: '#A855F7' },
  { label: 'Cobalt', hex: '#3B82F6' },
  { label: 'Emerald', hex: '#10B981' },
  { label: 'Gold', hex: '#F59E0B' },
] as const;

const CLOCK_BG_SWATCHES = [
  { label: 'Obsidian', hex: '#0B0D13' },
  { label: 'Plum Night', hex: '#150B16' },
  { label: 'Deep Navy', hex: '#0A1120' },
  { label: 'Forest Night', hex: '#091612' },
  { label: 'Burgundy', hex: '#1B0B10' },
  { label: 'Warm Espresso', hex: '#181412' },
] as const;

function getNextMidnightIstIso(): string {
  const nowIst = Date.now() + 5.5 * 60 * 60 * 1000;
  const d = new Date(nowIst);
  d.setUTCHours(24, 0, 0, 0);
  return epochMsToIstIso(d.getTime() - 5.5 * 60 * 60 * 1000);
}

export function SecretEditorModal({
  open,
  config,
  initialDraftOverride,
  unlockedPasscode,
  onClose,
  onStartLiveReposition,
  onLaunchPreview,
}: SecretEditorModalProps) {
  const reelLabelId = useId();
  const [dateController] = useState(createDateInputController);
  const [draft, setDraft] = useState<CelebrationConfig>(config);
  const [dateInput, setDateInput] = useState(() =>
    istIsoToLocalInput(config.targetIsoIst),
  );
  const [accentHexInput, setAccentHexInput] = useState(config.accentColor);
  const [clockBgHexInput, setClockBgHexInput] = useState(config.clockBgColor);
  const [autoSyncCopy, setAutoSyncCopy] = useState(true);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [publishRun, setPublishRun] = useState(0);
  const [hasPublished, setHasPublished] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<'clock' | 'card' | null>(
    null,
  );
  const [editingTarget, setEditingTarget] = useState<'clock' | 'card' | null>(
    null,
  );
  const [pasteNotice, setPasteNotice] = useState<{
    target: 'clock' | 'card';
    text: string;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const wasOpenRef = useRef(false);
  const clockFileInputRef = useRef<HTMLInputElement | null>(null);
  const cardFileInputRef = useRef<HTMLInputElement | null>(null);
  const positionPadRef = useRef<HTMLDivElement | null>(null);
  const draggingPadRef = useRef(false);
  const rawObjectUrlsRef = useRef<{ clock: string | null; card: string | null }>({
    clock: null,
    card: null,
  });

  const revokeRawUrl = (target: 'clock' | 'card') => {
    const existing = rawObjectUrlsRef.current[target];
    if (existing) {
      URL.revokeObjectURL(existing);
      rawObjectUrlsRef.current[target] = null;
    }
  };

  useEffect(() => {
    return () => {
      if (rawObjectUrlsRef.current.clock) {
        URL.revokeObjectURL(rawObjectUrlsRef.current.clock);
        rawObjectUrlsRef.current.clock = null;
      }
      if (rawObjectUrlsRef.current.card) {
        URL.revokeObjectURL(rawObjectUrlsRef.current.card);
        rawObjectUrlsRef.current.card = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      setEditingTarget(null);
      revokeRawUrl('clock');
      revokeRawUrl('card');
      return;
    }
    const source = initialDraftOverride ?? config;
    const nextLocal = istIsoToLocalInput(source.targetIsoIst);
    setDraft(source);
    setDateInput(nextLocal);
    setAccentHexInput(source.accentColor);
    setClockBgHexInput(source.clockBgColor);
    setAutoSyncCopy(!initialDraftOverride);
    setShowAdvanced(false);
    setPasteNotice(null);
    setStatusMessage(null);
    setHasPublished(false);
    setEditingTarget(null);
    setPublishRun((n) => n + 1);
    if (wasOpenRef.current) {
      dateController.setValue(nextLocal);
    }
    wasOpenRef.current = true;
  }, [open, config, initialDraftOverride, dateController]);

  const draftAccent = normalizeHexColor(draft.accentColor, '#EF4444');
  const publishSweepColors = useMemo(
    () => [
      mixHex(draftAccent, '#040814', 0.45),
      draftAccent,
      mixHex(draftAccent, '#FFFFFF', 0.34),
      mixHex(draftAccent, '#FFFFFF', 0.8),
    ],
    [draftAccent],
  );

  if (!open) return null;

  const currentTargetIso = localInputToIstIso(dateInput);
  const istSummary = formatIstDisplay(currentTargetIso);
  const draftSoftAccent = getSoftAccentHex(draftAccent);
  const draftClockBg = normalizeHexColor(draft.clockBgColor, '#0B0D13');
  const contrastOnAccent = getContrastTextColor(draftAccent);
  const safeClockBgPreview = sanitizeImageSource(draft.clockBgImage);
  const safeFinalCardPreview = sanitizeImageSource(draft.finalCardImage);

  const syncDraftTarget = (nextLocal: string) => {
    setDateInput(nextLocal);
    const nextIso = localInputToIstIso(nextLocal);
    const formatted = formatIstDisplay(nextIso);
    setDraft((prev) => ({
      ...prev,
      targetIsoIst: nextIso,
      shortBadge: formatted.monthDayBadge.slice(
        0,
        CELEBRATION_LIMITS.shortBadgeMax,
      ),
      editionLabel: `${formatted.dateLabel} · Special Edition`.slice(
        0,
        CELEBRATION_LIMITS.editionLabelMax,
      ),
    }));
  };

  const applyNewTargetIso = (nextIso: string) => {
    const nextLocal = istIsoToLocalInput(nextIso);
    dateController.setValue(nextLocal);
    syncDraftTarget(nextLocal);
  };

  const handleReelValueChange = (nextLocal: string | null) => {
    if (!nextLocal) return;
    syncDraftTarget(nextLocal);
  };

  const handleOccasionChange = (nextName: string) => {
    if (autoSyncCopy) {
      setDraft((prev) =>
        buildAutoCopyForOccasion(nextName, currentTargetIso, {
          ...prev,
          occasionName: nextName,
        }),
      );
      return;
    }
    setDraft((prev) => ({ ...prev, occasionName: nextName }));
  };

  const handleAccentHexChange = (value: string) => {
    setAccentHexInput(value);
    if (HEX_COLOR_PATTERN.test(value.trim())) {
      setDraft((prev) => ({
        ...prev,
        accentColor: value.trim().toUpperCase(),
      }));
    }
  };

  const handleSelectAccentColor = (hex: string) => {
    const upper = normalizeHexColor(hex, '#EF4444');
    setAccentHexInput(upper);
    setDraft((prev) => ({ ...prev, accentColor: upper }));
  };

  const handleClockBgHexChange = (value: string) => {
    setClockBgHexInput(value);
    if (HEX_COLOR_PATTERN.test(value.trim())) {
      setDraft((prev) => ({
        ...prev,
        clockBgColor: value.trim().toUpperCase(),
      }));
    }
  };

  const handleSelectClockBgColor = (hex: string) => {
    const upper = normalizeHexColor(hex, '#0B0D13');
    setClockBgHexInput(upper);
    setDraft((prev) => ({ ...prev, clockBgColor: upper }));
  };

  const processImageBlob = async (blob: Blob, target: 'clock' | 'card', successLabel: string) => {
    setStatusMessage(null);
    setPasteNotice(null);
    setUploadingTarget(target);
    try {
      const compressed = await compressImageFileToDataUrl(blob, {
        maxDimension: target === 'clock' ? 960 : 720,
        maxLength: CELEBRATION_LIMITS.imageDataMax,
      });
      revokeRawUrl(target);
      rawObjectUrlsRef.current[target] = URL.createObjectURL(blob);
      setDraft((prev) => ({
        ...prev,
        ...(target === 'clock'
          ? { clockBgImage: compressed }
          : { finalCardImage: compressed }),
      }));
      setPasteNotice({ target, text: `${successLabel} — tap Edit to crop or rotate` });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Could not process the image.',
      });
    } finally {
      setUploadingTarget(null);
    }
  };

  const applyPastedTextImage = async (rawText: string, target: 'clock' | 'card') => {
    const trimmed = rawText.trim();
    if (!trimmed) return false;
    if (trimmed.startsWith('data:image/')) {
      try {
        const res = await fetch(trimmed);
        const blob = await res.blob();
        await processImageBlob(blob, target, 'Pasted & optimized');
        return true;
      } catch {
        setStatusMessage({
          type: 'error',
          text: 'Could not decode pasted image data.',
        });
        return true;
      }
    }
    if (/^https?:\/\/\S+$/i.test(trimmed) || /^\/[^\s]*$/.test(trimmed)) {
      revokeRawUrl(target);
      setDraft((prev) => ({
        ...prev,
        ...(target === 'clock'
          ? { clockBgImage: trimmed }
          : { finalCardImage: trimmed }),
      }));
      setPasteNotice({ target, text: 'Image URL pasted' });
      return true;
    }
    return false;
  };

  const handleImageFileSelect = async (
    e: ChangeEvent<HTMLInputElement>,
    target: 'clock' | 'card',
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setStatusMessage({
        type: 'error',
        text: 'Please choose an image file (PNG, JPG, WebP, or GIF).',
      });
      return;
    }
    await processImageBlob(file, target, 'Uploaded & optimized');
  };

  const handleImagePaste = async (
    e: ClipboardEvent<HTMLElement>,
    target: 'clock' | 'card',
  ) => {
    const items = e.clipboardData?.items;
    if (items) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            await processImageBlob(blob, target, 'Image pasted & optimized');
            return;
          }
        }
      }
    }

    const files = e.clipboardData?.files;
    if (files && files.length > 0 && files[0].type.startsWith('image/')) {
      e.preventDefault();
      await processImageBlob(files[0], target, 'Image pasted & optimized');
      return;
    }

    const text = e.clipboardData?.getData('text/plain') ?? '';
    if (text.trim().startsWith('data:image/')) {
      e.preventDefault();
      await applyPastedTextImage(text, target);
    }
  };

  const handleClipboardButtonPaste = async (target: 'clock' | 'card') => {
    setStatusMessage(null);
    try {
      if (navigator.clipboard?.read) {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imageType = item.types.find((t) => t.startsWith('image/'));
          if (imageType) {
            const blob = await item.getType(imageType);
            await processImageBlob(blob, target, 'Image pasted & optimized');
            return;
          }
        }
      }
      if (navigator.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        const handled = await applyPastedTextImage(text, target);
        if (handled) return;
      }
      setPasteNotice({
        target,
        text: 'No image found — press Ctrl+V / Cmd+V in the box.',
      });
    } catch {
      setPasteNotice({
        target,
        text: 'Click the box and press Ctrl+V / Cmd+V to paste.',
      });
    }
  };

  const updateClockOffsetFromPad = (clientX: number, clientY: number) => {
    const el = positionPadRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = ((clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    const ny = ((clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    let nextX = clampClockOffset(
      nx * CELEBRATION_LIMITS.clockOffsetXMax,
      CELEBRATION_LIMITS.clockOffsetXMin,
      CELEBRATION_LIMITS.clockOffsetXMax,
    );
    let nextY = clampClockOffset(
      ny * CELEBRATION_LIMITS.clockOffsetYMax,
      CELEBRATION_LIMITS.clockOffsetYMin,
      CELEBRATION_LIMITS.clockOffsetYMax,
    );
    if (Math.abs(nextX) < 2) nextX = 0;
    if (Math.abs(nextY) < 2) nextY = 0;
    setDraft((prev) => ({
      ...prev,
      clockOffsetX: nextX,
      clockOffsetY: nextY,
    }));
  };

  const handlePadPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    draggingPadRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateClockOffsetFromPad(e.clientX, e.clientY);
  };

  const handlePadPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingPadRef.current) return;
    updateClockOffsetFromPad(e.clientX, e.clientY);
  };

  const handlePadPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    draggingPadRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleResetDefaults = () => {
    const defaultLocal = istIsoToLocalInput(
      DEFAULT_CELEBRATION_CONFIG.targetIsoIst,
    );
    dateController.setValue(defaultLocal);
    setDraft(DEFAULT_CELEBRATION_CONFIG);
    setDateInput(defaultLocal);
    setAccentHexInput(DEFAULT_CELEBRATION_CONFIG.accentColor);
    setClockBgHexInput(DEFAULT_CELEBRATION_CONFIG.clockBgColor);
    revokeRawUrl('clock');
    revokeRawUrl('card');
    setEditingTarget(null);
    setAutoSyncCopy(true);
    setStatusMessage(null);
    setHasPublished(false);
    setPublishRun((n) => n + 1);
  };

  const buildSanitizedDraft = (): CelebrationConfig =>
    sanitizeCelebrationConfig({
      ...draft,
      targetIsoIst: localInputToIstIso(dateInput),
    });

  const handlePublishAction = async () => {
    setStatusMessage(null);
    if (formRef.current && !formRef.current.reportValidity()) {
      throw new Error('Please fill in the required occasion and message fields.');
    }

    const sanitized = buildSanitizedDraft();
    const passcodeToSend = unlockedPasscode || EDITOR_PASSCODE;

    try {
      const batch = writeBatch(db);
      const stamp = serverTimestamp();

      batch.set(doc(db, PUBLISH_TOKEN_PATH), {
        passcode: passcodeToSend,
        updatedAt: stamp,
      });

      batch.set(doc(db, CELEBRATION_DOC_PATH), {
        ...sanitized,
        updatedAt: stamp,
      });

      await batch.commit();
      setHasPublished(true);
      setStatusMessage({
        type: 'success',
        text: 'Published universally! Everyone now sees the updated countdown, colors, images, and celebration card.',
      });
    } catch (error) {
      try {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          CELEBRATION_DOC_PATH,
        );
      } catch (wrapped) {
        throw wrapped instanceof Error
          ? wrapped
          : new Error('Failed to publish universal update.');
      }
    }
  };

  const handlePublishError = (error: unknown) => {
    setStatusMessage({
      type: 'error',
      text:
        error instanceof Error
          ? error.message
          : 'Failed to publish universal update.',
    });
  };

  const editorSourceUrl = editingTarget
    ? rawObjectUrlsRef.current[editingTarget] ??
      (editingTarget === 'clock' ? safeClockBgPreview : safeFinalCardPreview)
    : '';

  return (
    <>
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="secret-studio-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-6"
    >
      <form
        ref={formRef}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => e.preventDefault()}
        className="w-full max-w-2xl max-h-[92dvh] rounded-3xl bg-[#130D12]/98 border border-white/15 shadow-[0_30px_90px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden text-left"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 bg-white/[0.02]">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-[#FBBF24] shrink-0" />
            <div>
              <h2
                id="secret-studio-title"
                className="font-display text-base sm:text-lg font-bold text-white leading-tight"
              >
                Celebration Studio
              </h2>
              <p className="text-[11px] text-white/55">
                Update the target time, occasion, theme colors, images, and card universally.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <GlassButton
              size="sm"
              material="tinted"
              className="bg-[#291F27] text-white"
              onClick={() => onLaunchPreview(buildSanitizedDraft())}
              icon={<HugeiconsIcon icon={PlayIcon} />}
              iconPosition="start"
            >
              Preview Ending
            </GlassButton>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close studio"
              className="p-1.5 rounded-xl text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Form Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {/* 1. Target Time (IST) via GlassDateReel + Quick Time Shortcuts */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                id={reelLabelId}
                className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5"
                style={{ color: draftSoftAccent }}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Countdown Ends (IST)</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/85 tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
                <span>
                  {istSummary.dateLabel} · {istSummary.timeLabel} IST
                </span>
              </span>
            </div>

            <div className="flex flex-col items-center gap-3.5 py-1">
              <GlassDateReel
                aria-labelledby={reelLabelId}
                controller={dateController}
                defaultValue={dateInput}
                minuteStep={1}
                onValueChange={handleReelValueChange}
              />

              <div className="flex flex-wrap items-center justify-center gap-2">
                <GlassButton
                  size="sm"
                  material="tinted"
                  className="bg-orange-500 text-white"
                  onClick={() =>
                    applyNewTargetIso(epochMsToIstIso(Date.now() + 65 * 1000))
                  }
                >
                  +1 min
                </GlassButton>
                <GlassButton
                  size="sm"
                  tint={0}
                  className="text-white"
                  onClick={() =>
                    applyNewTargetIso(
                      epochMsToIstIso(Date.now() + 60 * 60 * 1000),
                    )
                  }
                >
                  In an hour
                </GlassButton>
                <GlassButton
                  size="sm"
                  tint={0}
                  className="text-white"
                  onClick={() => applyNewTargetIso(getNextMidnightIstIso())}
                >
                  12 AM Tonight
                </GlassButton>
                <GlassButton
                  size="sm"
                  material="tinted"
                  className="bg-purple-600 text-white"
                  onClick={() =>
                    applyNewTargetIso(DEFAULT_CELEBRATION_CONFIG.targetIsoIst)
                  }
                >
                  Mar 20, 2027
                </GlassButton>
              </div>
            </div>
          </div>

          {/* 2. Essential Occasion & Message */}
          <div className="space-y-3 pt-1">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="studio-occasion"
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: draftSoftAccent }}
                >
                  Occasion &amp; Message
                </label>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-white/70 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoSyncCopy}
                    onChange={(e) => setAutoSyncCopy(e.target.checked)}
                    style={{ accentColor: draftAccent }}
                    className="rounded border-white/30 bg-white/10"
                  />
                  <span>Auto-update headlines from Occasion</span>
                </label>
              </div>
              <input
                id="studio-occasion"
                type="text"
                required
                maxLength={CELEBRATION_LIMITS.occasionNameMax}
                value={draft.occasionName}
                onChange={(e) => handleOccasionChange(e.target.value)}
                placeholder="e.g. Vaishnavi Day, Birthday, Anniversary, New Year"
                className="w-full h-10 px-3 rounded-xl bg-white/[0.06] border border-white/15 text-sm text-white focus:outline-none focus:border-white/45"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="studio-headline"
                className="block text-xs font-medium text-white/80"
              >
                Celebration Headline (shown when clock hits zero)
              </label>
              <input
                id="studio-headline"
                type="text"
                required
                maxLength={CELEBRATION_LIMITS.introHeadlineMax}
                value={draft.introHeadline}
                onChange={(e) => {
                  setAutoSyncCopy(false);
                  setDraft((prev) => ({
                    ...prev,
                    introHeadline: e.target.value,
                  }));
                }}
                className="w-full h-10 px-3 rounded-xl bg-white/[0.06] border border-white/15 text-sm text-white focus:outline-none focus:border-white/45"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="studio-message"
                className="block text-xs font-medium text-white/80"
              >
                Keepsake Card Message (blank lines create paragraphs)
              </label>
              <textarea
                id="studio-message"
                required
                rows={4}
                maxLength={CELEBRATION_LIMITS.cardMessageMax}
                value={draft.cardMessage}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, cardMessage: e.target.value }))
                }
                className="w-full p-3 rounded-xl bg-white/[0.06] border border-white/15 text-sm text-white leading-relaxed focus:outline-none focus:border-white/45"
              />
            </div>
          </div>

          {/* 3. Theme Colors, Clock Background & Final Card Image */}
          <div className="border-t border-white/10 pt-4 space-y-4">
            <div
              className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5"
              style={{ color: draftSoftAccent }}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Theme, Clock Background &amp; Card Image</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Accent Color */}
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="studio-accent-hex"
                    className="text-xs font-medium text-white/85"
                  >
                    Accent Color
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      aria-label="Pick accent color"
                      type="color"
                      value={draftAccent}
                      onChange={(e) => handleSelectAccentColor(e.target.value)}
                      className="w-7 h-7 rounded-lg bg-transparent border border-white/20 cursor-pointer p-0.5"
                    />
                    <input
                      id="studio-accent-hex"
                      type="text"
                      value={accentHexInput}
                      maxLength={7}
                      onChange={(e) => handleAccentHexChange(e.target.value)}
                      onBlur={() => setAccentHexInput(draftAccent)}
                      className="w-20 h-7 px-2 rounded-lg bg-white/[0.06] border border-white/15 text-[11px] font-mono-tabular text-white uppercase focus:outline-none focus:border-white/45"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {ACCENT_SWATCHES.map((swatch) => {
                    const selected = draftAccent === swatch.hex;
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        title={swatch.label}
                        aria-label={`Set accent color ${swatch.label}`}
                        onClick={() => handleSelectAccentColor(swatch.hex)}
                        className={`w-6 h-6 rounded-full border transition-transform cursor-pointer ${
                          selected
                            ? 'scale-110 border-white ring-2 ring-white/40'
                            : 'border-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Clock Background Color */}
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="studio-clock-bg-hex"
                    className="text-xs font-medium text-white/85"
                  >
                    Clock Background Color
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      aria-label="Pick clock background color"
                      type="color"
                      value={draftClockBg}
                      onChange={(e) => handleSelectClockBgColor(e.target.value)}
                      className="w-7 h-7 rounded-lg bg-transparent border border-white/20 cursor-pointer p-0.5"
                    />
                    <input
                      id="studio-clock-bg-hex"
                      type="text"
                      value={clockBgHexInput}
                      maxLength={7}
                      onChange={(e) => handleClockBgHexChange(e.target.value)}
                      onBlur={() => setClockBgHexInput(draftClockBg)}
                      className="w-20 h-7 px-2 rounded-lg bg-white/[0.06] border border-white/15 text-[11px] font-mono-tabular text-white uppercase focus:outline-none focus:border-white/45"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {CLOCK_BG_SWATCHES.map((swatch) => {
                    const selected = draftClockBg === swatch.hex;
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        title={swatch.label}
                        aria-label={`Set clock background ${swatch.label}`}
                        onClick={() => handleSelectClockBgColor(swatch.hex)}
                        className={`w-6 h-6 rounded-full border transition-transform cursor-pointer ${
                          selected
                            ? 'scale-110 border-white ring-2 ring-white/40'
                            : 'border-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Clock Background Image + Final Card Image Controls (with Paste Support) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Clock Background Image */}
              <div
                tabIndex={0}
                onPaste={(e) => void handleImagePaste(e, 'clock')}
                className="rounded-2xl bg-white/[0.04] border border-white/10 focus-within:border-white/35 focus:outline-none focus:border-white/35 p-3.5 space-y-2.5 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-white/85">
                    Clock Background Image (optional)
                  </span>
                  {draft.clockBgImage && (
                    <button
                      type="button"
                      onClick={() => {
                        revokeRawUrl('clock');
                        setDraft((prev) => ({ ...prev, clockBgImage: '' }));
                        setPasteNotice(null);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-white/65 hover:text-white cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>

                {safeClockBgPreview && (
                  <button
                    type="button"
                    onClick={() => setEditingTarget('clock')}
                    title="Click to crop, rotate, or adjust"
                    className="group relative block h-20 w-full rounded-xl overflow-hidden border border-white/15 bg-black/40 cursor-pointer"
                  >
                    <img
                      src={safeClockBgPreview}
                      alt="Clock background preview"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute inset-0 bg-black/0 group-hover:bg-black/45 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all">
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/75 text-[11px] font-medium text-white border border-white/20">
                        <Crop className="w-3 h-3" />
                        <span>Edit</span>
                      </span>
                    </span>
                  </button>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    ref={clockFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleImageFileSelect(e, 'clock')}
                    className="sr-only"
                  />
                  <button
                    type="button"
                    disabled={uploadingTarget === 'clock'}
                    onClick={() => clockFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-white shrink-0 cursor-pointer transition-colors"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>
                      {uploadingTarget === 'clock' ? 'Optimizing…' : 'Upload'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={uploadingTarget === 'clock'}
                    onClick={() => void handleClipboardButtonPaste('clock')}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-white shrink-0 cursor-pointer transition-colors"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    <span>Paste</span>
                  </button>
                  {safeClockBgPreview && (
                    <button
                      type="button"
                      disabled={uploadingTarget === 'clock'}
                      onClick={() => setEditingTarget('clock')}
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-white/16 hover:bg-white/24 border border-white/25 text-xs font-medium text-white shrink-0 cursor-pointer transition-colors"
                    >
                      <Crop className="w-3.5 h-3.5" style={{ color: draftSoftAccent }} />
                      <span>Edit</span>
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  inputMode="url"
                  aria-label="Clock background image URL or paste image"
                  placeholder="Paste image (Ctrl+V) or https:// URL"
                  value={
                    draft.clockBgImage.startsWith('data:')
                      ? ''
                      : draft.clockBgImage
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.trim().startsWith('data:image/')) {
                      void applyPastedTextImage(val, 'clock');
                    } else {
                      revokeRawUrl('clock');
                      setDraft((prev) => ({
                        ...prev,
                        clockBgImage: val,
                      }));
                    }
                  }}
                  className="w-full h-8 px-2.5 rounded-xl bg-white/[0.06] border border-white/15 text-xs text-white placeholder:text-white/38 focus:outline-none focus:border-white/45"
                />
                {pasteNotice?.target === 'clock' && (
                  <p className="text-[11px] text-emerald-300/90">
                    {pasteNotice.text}
                  </p>
                )}
              </div>

              {/* Final Card Image */}
              <div
                tabIndex={0}
                onPaste={(e) => void handleImagePaste(e, 'card')}
                className="rounded-2xl bg-white/[0.04] border border-white/10 focus-within:border-white/35 focus:outline-none focus:border-white/35 p-3.5 space-y-2.5 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-white/85">
                    Final Card Image (optional)
                  </span>
                  {draft.finalCardImage && (
                    <button
                      type="button"
                      onClick={() => {
                        revokeRawUrl('card');
                        setDraft((prev) => ({ ...prev, finalCardImage: '' }));
                        setPasteNotice(null);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-white/65 hover:text-white cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>

                {safeFinalCardPreview && (
                  <button
                    type="button"
                    onClick={() => setEditingTarget('card')}
                    title="Click to crop, rotate, or adjust"
                    className="group relative block h-20 w-full rounded-xl overflow-hidden border border-white/15 bg-black/40 cursor-pointer"
                  >
                    <img
                      src={safeFinalCardPreview}
                      alt="Final card photo preview"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute inset-0 bg-black/0 group-hover:bg-black/45 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all">
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/75 text-[11px] font-medium text-white border border-white/20">
                        <Crop className="w-3 h-3" />
                        <span>Edit</span>
                      </span>
                    </span>
                  </button>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    ref={cardFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleImageFileSelect(e, 'card')}
                    className="sr-only"
                  />
                  <button
                    type="button"
                    disabled={uploadingTarget === 'card'}
                    onClick={() => cardFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-white shrink-0 cursor-pointer transition-colors"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>
                      {uploadingTarget === 'card' ? 'Optimizing…' : 'Upload'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={uploadingTarget === 'card'}
                    onClick={() => void handleClipboardButtonPaste('card')}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-white shrink-0 cursor-pointer transition-colors"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    <span>Paste</span>
                  </button>
                  {safeFinalCardPreview && (
                    <button
                      type="button"
                      disabled={uploadingTarget === 'card'}
                      onClick={() => setEditingTarget('card')}
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-white/16 hover:bg-white/24 border border-white/25 text-xs font-medium text-white shrink-0 cursor-pointer transition-colors"
                    >
                      <Crop className="w-3.5 h-3.5" style={{ color: draftSoftAccent }} />
                      <span>Edit</span>
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  inputMode="url"
                  aria-label="Final card image URL or paste image"
                  placeholder="Paste image (Ctrl+V) or https:// URL"
                  value={
                    draft.finalCardImage.startsWith('data:')
                      ? ''
                      : draft.finalCardImage
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.trim().startsWith('data:image/')) {
                      void applyPastedTextImage(val, 'card');
                    } else {
                      revokeRawUrl('card');
                      setDraft((prev) => ({
                        ...prev,
                        finalCardImage: val,
                      }));
                    }
                  }}
                  className="w-full h-8 px-2.5 rounded-xl bg-white/[0.06] border border-white/15 text-xs text-white placeholder:text-white/38 focus:outline-none focus:border-white/45"
                />
                {pasteNotice?.target === 'card' && (
                  <p className="text-[11px] text-emerald-300/90">
                    {pasteNotice.text}
                  </p>
                )}
              </div>
            </div>

            {/* Main Clock Position Controls */}
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-white/90">
                  <Move className="w-3.5 h-3.5" style={{ color: draftSoftAccent }} />
                  <span>Main Clock Position</span>
                </div>
                <button
                  type="button"
                  onClick={() => onStartLiveReposition(buildSanitizedDraft())}
                  className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-white/10 hover:bg-white/18 border border-white/15 text-[11px] font-medium text-white cursor-pointer transition-colors"
                >
                  <Move className="w-3 h-3" />
                  <span>Move on Live Screen</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.2fr] gap-3.5 items-center">
                {/* Interactive Mini Screen Drag Pad */}
                <div
                  ref={positionPadRef}
                  onPointerDown={handlePadPointerDown}
                  onPointerMove={handlePadPointerMove}
                  onPointerUp={handlePadPointerUp}
                  onPointerCancel={handlePadPointerUp}
                  role="application"
                  aria-label="Drag to reposition countdown clock"
                  style={{ backgroundColor: draftClockBg }}
                  className="relative h-28 w-full rounded-xl overflow-hidden border border-white/20 cursor-crosshair select-none touch-none"
                >
                  {safeClockBgPreview && (
                    <img
                      src={safeClockBgPreview}
                      alt=""
                      aria-hidden="true"
                      className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
                    />
                  )}
                  <div aria-hidden="true" className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-px bg-white/15 pointer-events-none" />
                  <div aria-hidden="true" className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-white/15 pointer-events-none" />
                  <div
                    aria-hidden="true"
                    className="absolute flex items-center gap-1 pointer-events-none"
                    style={{
                      left: `${50 + draft.clockOffsetX}%`,
                      top: `${50 + draft.clockOffsetY}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                  >
                    {[0, 1, 2, 3].map((idx) => (
                      <span
                        key={idx}
                        className="w-4 h-5 rounded-[3px] border border-white/40 shadow"
                        style={{
                          backgroundColor: idx === 3 ? draftAccent : 'rgba(18,22,34,0.9)',
                        }}
                      />
                    ))}
                  </div>
                </div>

                {/* Precision Sliders + Quick Anchors */}
                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-white/75">
                      <label htmlFor="clock-offset-x">Horizontal (X)</label>
                      <span className="font-mono-tabular text-white/90">
                        {draft.clockOffsetX > 0 ? '+' : ''}
                        {draft.clockOffsetX}%
                      </span>
                    </div>
                    <input
                      id="clock-offset-x"
                      type="range"
                      min={CELEBRATION_LIMITS.clockOffsetXMin}
                      max={CELEBRATION_LIMITS.clockOffsetXMax}
                      step={0.5}
                      value={draft.clockOffsetX}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          clockOffsetX: Number(e.target.value),
                        }))
                      }
                      style={{ accentColor: draftAccent }}
                      className="w-full h-1.5 rounded-full cursor-pointer"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-white/75">
                      <label htmlFor="clock-offset-y">Vertical (Y)</label>
                      <span className="font-mono-tabular text-white/90">
                        {draft.clockOffsetY > 0 ? '+' : ''}
                        {draft.clockOffsetY}%
                      </span>
                    </div>
                    <input
                      id="clock-offset-y"
                      type="range"
                      min={CELEBRATION_LIMITS.clockOffsetYMin}
                      max={CELEBRATION_LIMITS.clockOffsetYMax}
                      step={0.5}
                      value={draft.clockOffsetY}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          clockOffsetY: Number(e.target.value),
                        }))
                      }
                      style={{ accentColor: draftAccent }}
                      className="w-full h-1.5 rounded-full cursor-pointer"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {[
                      { label: 'Top', x: 0, y: -26 },
                      { label: 'Center', x: 0, y: 0 },
                      { label: 'Bottom', x: 0, y: 26 },
                    ].map((preset) => {
                      const active =
                        draft.clockOffsetX === preset.x && draft.clockOffsetY === preset.y;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              clockOffsetX: preset.x,
                              clockOffsetY: preset.y,
                            }))
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'bg-white/20 border-white/40 text-white'
                              : 'bg-white/[0.05] border-white/12 text-white/70 hover:text-white hover:bg-white/10'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Optional Collapsible Fine Details */}
          <div className="border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="w-full flex items-center justify-between py-1.5 text-xs font-medium text-white/70 hover:text-white cursor-pointer"
            >
              <span>Customize Badge, Greeting, Sign-Off &amp; Prompts</span>
              {showAdvanced ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {showAdvanced && (
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="studio-badge"
                      className="block text-xs font-medium text-white/75"
                    >
                      Crest Badge
                    </label>
                    <input
                      id="studio-badge"
                      type="text"
                      required
                      maxLength={CELEBRATION_LIMITS.shortBadgeMax}
                      value={draft.shortBadge}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          shortBadge: e.target.value,
                        }))
                      }
                      className="w-full h-9 px-3 rounded-xl bg-white/[0.06] border border-white/15 text-xs text-white uppercase focus:outline-none focus:border-white/45"
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label
                      htmlFor="studio-edition"
                      className="block text-xs font-medium text-white/75"
                    >
                      Edition Subtitle
                    </label>
                    <input
                      id="studio-edition"
                      type="text"
                      required
                      maxLength={CELEBRATION_LIMITS.editionLabelMax}
                      value={draft.editionLabel}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          editionLabel: e.target.value,
                        }))
                      }
                      className="w-full h-9 px-3 rounded-xl bg-white/[0.06] border border-white/15 text-xs text-white focus:outline-none focus:border-white/45"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="studio-intro-sub"
                      className="block text-xs font-medium text-white/75"
                    >
                      Activation Prompt
                    </label>
                    <input
                      id="studio-intro-sub"
                      type="text"
                      required
                      maxLength={CELEBRATION_LIMITS.introSubtitleMax}
                      value={draft.introSubtitle}
                      onChange={(e) => {
                        setAutoSyncCopy(false);
                        setDraft((prev) => ({
                          ...prev,
                          introSubtitle: e.target.value,
                        }));
                      }}
                      className="w-full h-9 px-3 rounded-xl bg-white/[0.06] border border-white/15 text-xs text-white focus:outline-none focus:border-white/45"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="studio-cover-sub"
                      className="block text-xs font-medium text-white/75"
                    >
                      Card Cover Subtitle
                    </label>
                    <input
                      id="studio-cover-sub"
                      type="text"
                      required
                      maxLength={CELEBRATION_LIMITS.cardCoverSubtitleMax}
                      value={draft.cardCoverSubtitle}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          cardCoverSubtitle: e.target.value,
                        }))
                      }
                      className="w-full h-9 px-3 rounded-xl bg-white/[0.06] border border-white/15 text-xs text-white focus:outline-none focus:border-white/45"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="studio-greeting"
                      className="block text-xs font-medium text-white/75"
                    >
                      Letter Greeting
                    </label>
                    <input
                      id="studio-greeting"
                      type="text"
                      required
                      maxLength={CELEBRATION_LIMITS.cardGreetingTitleMax}
                      value={draft.cardGreetingTitle}
                      onChange={(e) => {
                        setAutoSyncCopy(false);
                        setDraft((prev) => ({
                          ...prev,
                          cardGreetingTitle: e.target.value,
                        }));
                      }}
                      className="w-full h-9 px-3 rounded-xl bg-white/[0.06] border border-white/15 text-xs text-white focus:outline-none focus:border-white/45"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="studio-signoff"
                      className="block text-xs font-medium text-white/75"
                    >
                      Closing Sign-Off
                    </label>
                    <input
                      id="studio-signoff"
                      type="text"
                      required
                      maxLength={CELEBRATION_LIMITS.cardSignOffMax}
                      value={draft.cardSignOff}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          cardSignOff: e.target.value,
                        }))
                      }
                      className="w-full h-9 px-3 rounded-xl bg-white/[0.06] border border-white/15 text-xs text-white focus:outline-none focus:border-white/45"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="studio-highlight"
                    className="block text-xs font-medium text-white/75"
                  >
                    Occasion Tab Blessing Note
                  </label>
                  <input
                    id="studio-highlight"
                    type="text"
                    required
                    maxLength={CELEBRATION_LIMITS.cardHighlightNoteMax}
                    value={draft.cardHighlightNote}
                    onChange={(e) => {
                      setAutoSyncCopy(false);
                      setDraft((prev) => ({
                        ...prev,
                        cardHighlightNote: e.target.value,
                      }));
                    }}
                    className="w-full h-9 px-3 rounded-xl bg-white/[0.06] border border-white/15 text-xs text-white focus:outline-none focus:border-white/45"
                  />
                </div>
              </div>
            )}
          </div>

          {statusMessage && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium border ${
                statusMessage.type === 'success'
                  ? 'bg-[#10B981]/15 border-[#34D399]/35 text-[#A7F3D0]'
                  : 'bg-[#EF4444]/15 border-[#F87171]/40 text-[#FECACA]'
              }`}
            >
              {statusMessage.text}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 sm:px-6 py-4 border-t border-white/10 bg-white/[0.02] flex flex-wrap items-center justify-between gap-3">
          <GlassButton
            size="sm"
            tint={0}
            className="text-white"
            onClick={handleResetDefaults}
            icon={<HugeiconsIcon icon={RotateClockwiseIcon} />}
            iconPosition="start"
          >
            Reset Defaults
          </GlassButton>

          <div className="flex flex-wrap items-center gap-2.5">
            {hasPublished && (
              <button
                type="button"
                onClick={() => {
                  setHasPublished(false);
                  setPublishRun((n) => n + 1);
                }}
                className="flex cursor-pointer items-center gap-1.5 px-2 py-1 text-xs font-medium text-white/65 hover:text-white transition-colors"
              >
                <HugeiconsIcon icon={RotateCcwIcon} className="size-3.5" />
                <span>Start over</span>
              </button>
            )}
            <GlassButton
              size="md"
              tint={0}
              className="text-white"
              onClick={onClose}
            >
              Close
            </GlassButton>
            <GlassActionButton
              resetKey={publishRun}
              size="md"
              material="tinted"
              pendingLabel="Publishing"
              successLabel="Published"
              errorLabel="Retry Publish"
              style={{ backgroundColor: draftAccent, color: contrastOnAccent }}
              onAction={handlePublishAction}
              onActionError={handlePublishError}
              sweep={{ from: 'center', colors: publishSweepColors }}
            >
              Publish Universally
            </GlassActionButton>
          </div>
        </div>
      </form>
    </div>

    <ImageEditorModal
      open={editingTarget !== null && Boolean(editorSourceUrl)}
      sourceUrl={editorSourceUrl}
      targetLabel={
        editingTarget === 'clock' ? 'Clock Background Image' : 'Final Card Photo'
      }
      maxOutputDimension={editingTarget === 'clock' ? 960 : 720}
      defaultAspect={editingTarget === 'card' ? '1:1' : 'free'}
      accentColor={draftAccent}
      onCancel={() => setEditingTarget(null)}
      onApply={(dataUrl, editedBlob) => {
        if (!editingTarget) return;
        const target = editingTarget;
        revokeRawUrl(target);
        rawObjectUrlsRef.current[target] = URL.createObjectURL(editedBlob);
        setDraft((prev) => ({
          ...prev,
          ...(target === 'clock'
            ? { clockBgImage: dataUrl }
            : { finalCardImage: dataUrl }),
        }));
        setPasteNotice({ target, text: 'Edits applied & optimized' });
        setEditingTarget(null);
      }}
    />
    </>
  );
}
