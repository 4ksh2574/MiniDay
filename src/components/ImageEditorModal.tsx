import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Check,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  CELEBRATION_LIMITS,
  getContrastTextColor,
  getSoftAccentHex,
  mixHex,
  normalizeHexColor,
} from '../config/celebrationConfig';

export interface ImageEditorModalProps {
  open: boolean;
  sourceUrl: string;
  targetLabel: string;
  maxOutputDimension: number;
  defaultAspect?: AspectId;
  accentColor?: string;
  onCancel: () => void;
  onApply: (dataUrl: string, editedBlob: Blob) => void;
}

export type AspectId = 'free' | '1:1' | '4:3' | '3:4' | '16:9' | '9:16';

interface AspectPreset {
  id: AspectId;
  label: string;
  ratio: number | null;
}

const ASPECT_PRESETS: readonly AspectPreset[] = [
  { id: 'free', label: 'Free', ratio: null },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '3:4', label: '3:4', ratio: 3 / 4 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
];

interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ImageAdjustments {
  brightness: number; // 50..150 (100 neutral)
  contrast: number; // 50..150 (100 neutral)
  saturation: number; // 0..200 (100 neutral)
  warmth: number; // -50..50 (0 neutral)
  sepia: number; // 0..100 (0 neutral)
}

interface EditorState {
  rotation: number; // 0, 90, 180, 270
  straighten: number; // -45..45
  flipX: boolean;
  flipY: boolean;
  zoom: number; // 1..3
  aspectId: AspectId;
  crop: CropRect;
  adjust: ImageAdjustments;
  presetId: string;
}

interface FilterPreset {
  id: string;
  label: string;
  adjust: ImageAdjustments;
}

const NEUTRAL_ADJUST: ImageAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  warmth: 0,
  sepia: 0,
};

const FILTER_PRESETS: readonly FilterPreset[] = [
  { id: 'original', label: 'Original', adjust: NEUTRAL_ADJUST },
  {
    id: 'warm',
    label: 'Golden',
    adjust: { brightness: 104, contrast: 106, saturation: 112, warmth: 24, sepia: 8 },
  },
  {
    id: 'vivid',
    label: 'Vivid',
    adjust: { brightness: 103, contrast: 116, saturation: 132, warmth: 4, sepia: 0 },
  },
  {
    id: 'soft',
    label: 'Soft',
    adjust: { brightness: 108, contrast: 92, saturation: 88, warmth: 10, sepia: 6 },
  },
  {
    id: 'vintage',
    label: 'Film',
    adjust: { brightness: 102, contrast: 96, saturation: 82, warmth: 18, sepia: 32 },
  },
  {
    id: 'fade',
    label: 'Cool',
    adjust: { brightness: 104, contrast: 98, saturation: 92, warmth: -24, sepia: 0 },
  },
  {
    id: 'bw',
    label: 'B&W',
    adjust: { brightness: 104, contrast: 118, saturation: 0, warmth: 0, sepia: 0 },
  },
];

type DragHandle = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const MIN_CROP = 0.08;
const PREVIEW_MAX_SIDE = 960;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getAspectRatio(id: AspectId): number | null {
  return ASPECT_PRESETS.find((p) => p.id === id)?.ratio ?? null;
}

function getBaseDimensions(naturalW: number, naturalH: number, rotation: number) {
  const norm = ((rotation % 360) + 360) % 360;
  const swapped = norm === 90 || norm === 270;
  return {
    baseW: swapped ? naturalH : naturalW,
    baseH: swapped ? naturalW : naturalH,
    normRotation: norm,
  };
}

function buildCenteredCrop(stageAspect: number, ratio: number | null): CropRect {
  if (!ratio || stageAspect <= 0) {
    return { x: 0, y: 0, w: 1, h: 1 };
  }
  const normRatio = ratio / stageAspect;
  if (normRatio >= 1) {
    const h = clamp(1 / normRatio, MIN_CROP, 1);
    return { x: 0, y: (1 - h) / 2, w: 1, h };
  }
  const w = clamp(normRatio, MIN_CROP, 1);
  return { x: (1 - w) / 2, y: 0, w, h: 1 };
}

function buildFilterString(adjust: ImageAdjustments): string {
  const warmSepia = adjust.warmth > 0 ? adjust.warmth * 0.6 : 0;
  const totalSepia = clamp(adjust.sepia + warmSepia, 0, 100);
  const hueShift =
    adjust.warmth >= 0 ? -adjust.warmth * 0.16 : -adjust.warmth * 0.34;
  const warmSat = adjust.warmth > 0 ? adjust.warmth * 0.25 : 0;
  const totalSat = clamp(adjust.saturation + warmSat, 0, 220);
  const coolBright = adjust.warmth < 0 ? -adjust.warmth * 0.08 : 0;
  const totalBright = clamp(adjust.brightness + coolBright, 40, 175);

  return [
    `brightness(${totalBright.toFixed(1)}%)`,
    `contrast(${adjust.contrast.toFixed(1)}%)`,
    `saturate(${totalSat.toFixed(1)}%)`,
    totalSepia > 0.2 ? `sepia(${totalSepia.toFixed(1)}%)` : '',
    Math.abs(hueShift) > 0.2 ? `hue-rotate(${hueShift.toFixed(1)}deg)` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function drawTransformedStage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  stageW: number,
  stageH: number,
  state: EditorState,
) {
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  const { baseW, baseH, normRotation } = getBaseDimensions(
    naturalW,
    naturalH,
    state.rotation,
  );

  const stageScale = stageW / Math.max(1, baseW);
  const straightenRad = (state.straighten * Math.PI) / 180;
  const c = Math.abs(Math.cos(straightenRad));
  const s = Math.abs(Math.sin(straightenRad));
  const fillScale =
    state.straighten !== 0
      ? Math.max((baseW * c + baseH * s) / baseW, (baseW * s + baseH * c) / baseH)
      : 1;
  const totalScale = fillScale * state.zoom;

  ctx.save();
  ctx.fillStyle = '#0B0D13';
  ctx.fillRect(0, 0, stageW, stageH);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const supportsFilter = 'filter' in ctx;
  if (supportsFilter) {
    ctx.filter = buildFilterString(state.adjust);
  }

  ctx.translate(stageW / 2, stageH / 2);
  ctx.scale(totalScale, totalScale);
  ctx.scale(state.flipX ? -1 : 1, state.flipY ? -1 : 1);
  ctx.rotate(((normRotation + state.straighten) * Math.PI) / 180);

  const drawW = naturalW * stageScale;
  const drawH = naturalH * stageScale;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

  ctx.restore();
}

function createInitialState(aspectId: AspectId, stageAspect: number): EditorState {
  return {
    rotation: 0,
    straighten: 0,
    flipX: false,
    flipY: false,
    zoom: 1,
    aspectId,
    crop: buildCenteredCrop(stageAspect, getAspectRatio(aspectId)),
    adjust: { ...NEUTRAL_ADJUST },
    presetId: 'original',
  };
}

function resizeCropWithHandle(
  start: CropRect,
  handle: DragHandle,
  dx: number,
  dy: number,
  ratio: number | null,
  stageAspect: number,
): CropRect {
  if (handle === 'move') {
    return {
      x: clamp(start.x + dx, 0, 1 - start.w),
      y: clamp(start.y + dy, 0, 1 - start.h),
      w: start.w,
      h: start.h,
    };
  }

  if (!ratio) {
    let left = start.x;
    let right = start.x + start.w;
    let top = start.y;
    let bottom = start.y + start.h;

    if (handle.includes('w')) left = clamp(start.x + dx, 0, right - MIN_CROP);
    if (handle.includes('e')) right = clamp(start.x + start.w + dx, left + MIN_CROP, 1);
    if (handle.includes('n')) top = clamp(start.y + dy, 0, bottom - MIN_CROP);
    if (handle.includes('s')) bottom = clamp(start.y + start.h + dy, top + MIN_CROP, 1);

    return { x: left, y: top, w: right - left, h: bottom - top };
  }

  const normRatio = ratio / stageAspect; // w / h in normalized coords
  const minW = Math.max(MIN_CROP, MIN_CROP * normRatio);
  const minH = Math.max(MIN_CROP, minW / normRatio);

  // Corner handles anchor the opposite corner
  if (handle === 'nw' || handle === 'ne' || handle === 'sw' || handle === 'se') {
    const anchorX = handle.includes('w') ? start.x + start.w : start.x;
    const anchorY = handle.includes('n') ? start.y + start.h : start.y;
    const maxW = handle.includes('w') ? anchorX : 1 - anchorX;
    const maxH = handle.includes('n') ? anchorY : 1 - anchorY;
    const cappedMaxW = Math.min(maxW, maxH * normRatio);

    const rawW = handle.includes('w') ? start.w - dx : start.w + dx;
    const rawH = handle.includes('n') ? start.h - dy : start.h + dy;
    const candidateW =
      Math.abs(rawW - start.w) >= Math.abs(rawH * normRatio - start.w)
        ? rawW
        : rawH * normRatio;

    const nextW = clamp(candidateW, Math.min(minW, cappedMaxW), cappedMaxW);
    const nextH = nextW / normRatio;

    return {
      x: handle.includes('w') ? anchorX - nextW : anchorX,
      y: handle.includes('n') ? anchorY - nextH : anchorY,
      w: nextW,
      h: nextH,
    };
  }

  // Edge handles anchor opposite edge midpoint and scale symmetrically
  const cx = start.x + start.w / 2;
  const cy = start.y + start.h / 2;

  if (handle === 'e' || handle === 'w') {
    const anchorX = handle === 'w' ? start.x + start.w : start.x;
    const maxWByX = handle === 'w' ? anchorX : 1 - anchorX;
    const maxHByY = 2 * Math.min(cy, 1 - cy);
    const cappedMaxW = Math.min(maxWByX, maxHByY * normRatio);
    const rawW = handle === 'w' ? start.w - dx : start.w + dx;
    const nextW = clamp(rawW, Math.min(minW, cappedMaxW), cappedMaxW);
    const nextH = nextW / normRatio;
    return {
      x: handle === 'w' ? anchorX - nextW : anchorX,
      y: clamp(cy - nextH / 2, 0, 1 - nextH),
      w: nextW,
      h: nextH,
    };
  }

  const anchorY = handle === 'n' ? start.y + start.h : start.y;
  const maxHByY = handle === 'n' ? anchorY : 1 - anchorY;
  const maxWByX = 2 * Math.min(cx, 1 - cx);
  const cappedMaxH = Math.min(maxHByY, maxWByX / normRatio);
  const rawH = handle === 'n' ? start.h - dy : start.h + dy;
  const nextH = clamp(rawH, Math.min(minH, cappedMaxH), cappedMaxH);
  const nextW = nextH * normRatio;
  return {
    x: clamp(cx - nextW / 2, 0, 1 - nextW),
    y: handle === 'n' ? anchorY - nextH : anchorY,
    w: nextW,
    h: nextH,
  };
}

async function exportEditedImage(
  img: HTMLImageElement,
  state: EditorState,
  maxOutputDimension: number,
  maxLength: number,
): Promise<{ dataUrl: string; blob: Blob }> {
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  const { baseW, baseH } = getBaseDimensions(naturalW, naturalH, state.rotation);

  // Build stage canvas large enough that cropped sub-regions retain crispness
  const maxStageDim = Math.min(2048, Math.max(baseW, baseH, maxOutputDimension));
  const stageScale = Math.min(1, maxStageDim / Math.max(baseW, baseH));
  const stageW = Math.max(64, Math.round(baseW * stageScale));
  const stageH = Math.max(64, Math.round(baseH * stageScale));

  const stageCanvas = document.createElement('canvas');
  stageCanvas.width = stageW;
  stageCanvas.height = stageH;
  const stageCtx = stageCanvas.getContext('2d');
  if (!stageCtx) {
    throw new Error('Canvas editing is unavailable in this browser.');
  }

  drawTransformedStage(stageCtx, img, stageW, stageH, state);

  const sx = clamp(Math.round(state.crop.x * stageW), 0, stageW - 1);
  const sy = clamp(Math.round(state.crop.y * stageH), 0, stageH - 1);
  const sw = clamp(Math.round(state.crop.w * stageW), 1, stageW - sx);
  const sh = clamp(Math.round(state.crop.h * stageH), 1, stageH - sy);

  const outCanvas = document.createElement('canvas');
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('Canvas export is unavailable in this browser.');
  }

  let scale = Math.min(1, maxOutputDimension / Math.max(sw, sh));
  const mimeCandidates = ['image/webp', 'image/jpeg'];
  const qualitySteps = [0.88, 0.78, 0.66, 0.54, 0.42, 0.34];

  for (let dimPass = 0; dimPass < 4; dimPass++) {
    const outW = Math.max(48, Math.round(sw * scale));
    const outH = Math.max(48, Math.round(sh * scale));
    outCanvas.width = outW;
    outCanvas.height = outH;
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.fillStyle = '#0B0D13';
    outCtx.fillRect(0, 0, outW, outH);
    outCtx.drawImage(stageCanvas, sx, sy, sw, sh, 0, 0, outW, outH);

    for (const mime of mimeCandidates) {
      for (const quality of qualitySteps) {
        let dataUrl = '';
        try {
          dataUrl = outCanvas.toDataURL(mime, quality);
        } catch {
          throw new Error(
            'This external image blocks editing. Download or copy-paste the image directly to edit it.',
          );
        }
        if (dataUrl.startsWith(`data:${mime};base64,`) && dataUrl.length <= maxLength) {
          const blob = await new Promise<Blob>((resolve, reject) => {
            outCanvas.toBlob(
              (b) => (b ? resolve(b) : reject(new Error('Failed to encode edited image.'))),
              mime,
              quality,
            );
          });
          return { dataUrl, blob };
        }
      }
    }

    scale *= 0.74;
  }

  throw new Error(
    'Edited image is still too large to save. Try cropping tighter or using a smaller photo.',
  );
}

export function ImageEditorModal({
  open,
  sourceUrl,
  targetLabel,
  maxOutputDimension,
  defaultAspect = 'free',
  accentColor = '#EF4444',
  onCancel,
  onApply,
}: ImageEditorModalProps) {
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'crop' | 'transform' | 'adjust'>('crop');
  const [editorState, setEditorState] = useState<EditorState>(() =>
    createInitialState(defaultAspect, 1),
  );
  const [history, setHistory] = useState<EditorState[]>([]);
  const [applying, setApplying] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    handle: DragHandle;
    startX: number;
    startY: number;
    startCrop: CropRect;
    stageW: number;
    stageH: number;
    snapshotState: EditorState;
  } | null>(null);
  const stateRef = useRef(editorState);
  stateRef.current = editorState;

  const accent = normalizeHexColor(accentColor, '#EF4444');
  const softAccent = getSoftAccentHex(accent);
  const contrastOnAccent = getContrastTextColor(accent);

  // Load image (with CORS attempt for external https:// links)
  useEffect(() => {
    if (!open || !sourceUrl) return;
    let active = true;
    setLoadedImg(null);
    setLoadError(null);
    setApplying(false);
    setActiveTab('crop');
    setHistory([]);

    const img = new Image();
    if (/^https?:\/\//i.test(sourceUrl)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (!active) return;
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) {
        setLoadError('Image has invalid dimensions.');
        return;
      }
      setLoadedImg(img);
      setEditorState(createInitialState(defaultAspect, w / h));
    };
    img.onerror = () => {
      if (!active) return;
      setLoadError(
        'Could not load this image for editing. If it is an external URL, save or copy-paste the image directly first.',
      );
    };
    img.src = sourceUrl;

    return () => {
      active = false;
    };
  }, [open, sourceUrl, defaultAspect]);

  // Close only this editor on Escape
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, onCancel]);

  const stageDims = useMemo(() => {
    if (!loadedImg) return { baseW: 1, baseH: 1, stageAspect: 1, previewW: 640, previewH: 640 };
    const { baseW, baseH } = getBaseDimensions(
      loadedImg.naturalWidth || loadedImg.width,
      loadedImg.naturalHeight || loadedImg.height,
      editorState.rotation,
    );
    const scale = Math.min(1, PREVIEW_MAX_SIDE / Math.max(baseW, baseH));
    return {
      baseW,
      baseH,
      stageAspect: baseW / Math.max(1, baseH),
      previewW: Math.max(120, Math.round(baseW * scale)),
      previewH: Math.max(120, Math.round(baseH * scale)),
    };
  }, [loadedImg, editorState.rotation]);

  // Repaint preview canvas whenever image or transform/filter state changes
  useEffect(() => {
    if (!open || !loadedImg || !canvasRef.current) return;
    const canvas = canvasRef.current;
    if (canvas.width !== stageDims.previewW || canvas.height !== stageDims.previewH) {
      canvas.width = stageDims.previewW;
      canvas.height = stageDims.previewH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawTransformedStage(
      ctx,
      loadedImg,
      stageDims.previewW,
      stageDims.previewH,
      editorState,
    );
  }, [open, loadedImg, stageDims.previewW, stageDims.previewH, editorState]);

  const commitState = useCallback(
    (updater: (prev: EditorState) => EditorState, pushHistory = true) => {
      setEditorState((prev) => {
        const next = updater(prev);
        if (pushHistory) {
          setHistory((h) => [...h.slice(-19), prev]);
        }
        return next;
      });
    },
    [],
  );

  const handleUndo = () => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setEditorState(previous);
      return h.slice(0, -1);
    });
  };

  const handleResetAll = () => {
    if (!loadedImg) return;
    const w = loadedImg.naturalWidth || loadedImg.width;
    const h = loadedImg.naturalHeight || loadedImg.height;
    commitState(() => createInitialState('free', w / Math.max(1, h)));
  };

  const handleRotate90 = (delta: -90 | 90) => {
    if (!loadedImg) return;
    commitState((prev) => {
      const nextRotation = ((prev.rotation + delta) % 360 + 360) % 360;
      const { baseW, baseH } = getBaseDimensions(
        loadedImg.naturalWidth || loadedImg.width,
        loadedImg.naturalHeight || loadedImg.height,
        nextRotation,
      );
      const nextAspect = baseW / Math.max(1, baseH);
      return {
        ...prev,
        rotation: nextRotation,
        crop: buildCenteredCrop(nextAspect, getAspectRatio(prev.aspectId)),
      };
    });
  };

  const handleSelectAspect = (aspectId: AspectId) => {
    commitState((prev) => {
      const ratio = getAspectRatio(aspectId);
      return {
        ...prev,
        aspectId,
        crop:
          ratio === null
            ? prev.crop
            : buildCenteredCrop(stageDims.stageAspect, ratio),
      };
    });
  };

  const startCropDrag = (
    e: ReactPointerEvent<HTMLElement>,
    handle: DragHandle,
  ) => {
    if (e.button !== 0 || !stageRef.current) return;
    e.stopPropagation();
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: stateRef.current.crop,
      stageW: rect.width,
      stageH: rect.height,
      snapshotState: stateRef.current,
    };
  };

  const moveCropDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    e.stopPropagation();
    const dx = (e.clientX - drag.startX) / drag.stageW;
    const dy = (e.clientY - drag.startY) / drag.stageH;
    const nextCrop = resizeCropWithHandle(
      drag.startCrop,
      drag.handle,
      dx,
      dy,
      getAspectRatio(drag.snapshotState.aspectId),
      stageDims.stageAspect,
    );
    setEditorState((prev) => ({ ...prev, crop: nextCrop }));
  };

  const endCropDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const changed =
      Math.abs(stateRef.current.crop.x - drag.startCrop.x) > 0.002 ||
      Math.abs(stateRef.current.crop.y - drag.startCrop.y) > 0.002 ||
      Math.abs(stateRef.current.crop.w - drag.startCrop.w) > 0.002 ||
      Math.abs(stateRef.current.crop.h - drag.startCrop.h) > 0.002;
    if (changed) {
      setHistory((h) => [...h.slice(-19), drag.snapshotState]);
    }
    dragRef.current = null;
    setIsDragging(false);
  };

  const handleApply = async () => {
    if (!loadedImg || applying) return;
    setApplying(true);
    setLoadError(null);
    try {
      const { dataUrl, blob } = await exportEditedImage(
        loadedImg,
        stateRef.current,
        maxOutputDimension,
        CELEBRATION_LIMITS.imageDataMax,
      );
      onApply(dataUrl, blob);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Failed to apply image edits.',
      );
    } finally {
      setApplying(false);
    }
  };

  const cropPixelW = Math.round(editorState.crop.w * stageDims.baseW);
  const cropPixelH = Math.round(editorState.crop.h * stageDims.baseH);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="image-editor-title"
      onClick={(e) => {
        e.stopPropagation();
        onCancel();
      }}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 backdrop-blur-md p-2.5 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[94dvh] rounded-3xl bg-[#110D12] border border-white/15 shadow-[0_36px_100px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden text-left"
      >
        {/* Top Bar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 bg-white/[0.02]">
          <div className="min-w-0">
            <h3
              id="image-editor-title"
              className="font-display text-sm sm:text-base font-bold text-white leading-tight truncate"
            >
              Edit {targetLabel}
            </h3>
            <p className="text-[11px] text-white/55 font-mono-tabular">
              {loadedImg
                ? `Crop ${cropPixelW} × ${cropPixelH} px${editorState.rotation ? ` · ${editorState.rotation}°` : ''}`
                : 'Loading image…'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={history.length === 0 || applying}
              onClick={handleUndo}
              title="Undo"
              aria-label="Undo last edit"
              className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white/[0.07] hover:bg-white/14 disabled:opacity-35 disabled:pointer-events-none border border-white/12 text-white cursor-pointer transition-colors"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!loadedImg || applying}
              onClick={handleResetAll}
              className="h-8 px-2.5 rounded-xl bg-white/[0.07] hover:bg-white/14 disabled:opacity-35 border border-white/12 text-[11px] font-medium text-white/85 hover:text-white cursor-pointer transition-colors"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={onCancel}
              aria-label="Close image editor"
              className="inline-flex items-center justify-center w-8 h-8 rounded-xl text-white/75 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Canvas Preview Stage */}
        <div className="relative flex-1 min-h-[240px] max-h-[50dvh] bg-[#07060A] flex items-center justify-center p-4 sm:p-6 overflow-hidden select-none">
          {!loadedImg && !loadError && (
            <div className="text-xs text-white/60">Preparing editor…</div>
          )}

          {loadError && !loadedImg && (
            <div className="max-w-sm rounded-2xl bg-red-500/12 border border-red-400/30 p-4 text-center space-y-2">
              <p className="text-xs text-red-200 leading-relaxed">{loadError}</p>
            </div>
          )}

          {loadedImg && (
            <div
              ref={stageRef}
              className="relative max-w-full max-h-full shadow-[0_18px_50px_rgba(0,0,0,0.75)] rounded-[3px] overflow-hidden"
              style={{
                aspectRatio: `${stageDims.baseW} / ${stageDims.baseH}`,
                maxHeight: 'calc(50dvh - 3rem)',
                maxWidth: '100%',
              }}
            >
              <canvas
                ref={canvasRef}
                className="block w-full h-full pointer-events-none"
              />

              {/* Interactive Crop Frame & Rule-of-Thirds Overlay */}
              <div
                onPointerDown={(e) => startCropDrag(e, 'move')}
                onPointerMove={moveCropDrag}
                onPointerUp={endCropDrag}
                onPointerCancel={endCropDrag}
                role="application"
                aria-label="Drag to reposition crop area"
                className={`absolute touch-none ${
                  isDragging ? 'cursor-grabbing' : 'cursor-grab'
                }`}
                style={{
                  left: `${editorState.crop.x * 100}%`,
                  top: `${editorState.crop.y * 100}%`,
                  width: `${editorState.crop.w * 100}%`,
                  height: `${editorState.crop.h * 100}%`,
                  boxShadow: '0 0 0 9999px rgba(5, 4, 8, 0.66)',
                  border: `1.5px solid ${mixHex(accent, '#FFFFFF', 0.62)}`,
                }}
              >
                {/* Rule-of-thirds grid lines */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-white/30"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-2/3 w-px bg-white/30"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-1/3 h-px bg-white/30"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-2/3 h-px bg-white/30"
                />

                {/* Corner L-handles */}
                {(
                  [
                    {
                      id: 'nw',
                      cls: '-top-2 -left-2 cursor-nwse-resize',
                      barCls: 'top-2 left-2 border-t-[3px] border-l-[3px]',
                    },
                    {
                      id: 'ne',
                      cls: '-top-2 -right-2 cursor-nesw-resize',
                      barCls: 'top-2 right-2 border-t-[3px] border-r-[3px]',
                    },
                    {
                      id: 'sw',
                      cls: '-bottom-2 -left-2 cursor-nesw-resize',
                      barCls: 'bottom-2 left-2 border-b-[3px] border-l-[3px]',
                    },
                    {
                      id: 'se',
                      cls: '-bottom-2 -right-2 cursor-nwse-resize',
                      barCls: 'bottom-2 right-2 border-b-[3px] border-r-[3px]',
                    },
                  ] as const
                ).map((corner) => (
                  <button
                    key={corner.id}
                    type="button"
                    aria-label={`Resize crop ${corner.id.toUpperCase()}`}
                    onPointerDown={(e) => startCropDrag(e, corner.id)}
                    onPointerMove={moveCropDrag}
                    onPointerUp={endCropDrag}
                    onPointerCancel={endCropDrag}
                    className={`absolute w-7 h-7 touch-none flex items-center justify-center bg-transparent border-0 p-0 ${corner.cls}`}
                  >
                    <span
                      className={`pointer-events-none absolute w-3.5 h-3.5 border-white drop-shadow ${corner.barCls}`}
                    />
                  </button>
                ))}

                {/* Edge midpoint bars */}
                {(
                  [
                    {
                      id: 'n',
                      cls: '-top-2.5 left-1/2 -translate-x-1/2 w-10 h-5 cursor-ns-resize',
                      barCls: 'w-6 h-[3px] rounded-full bg-white shadow',
                    },
                    {
                      id: 's',
                      cls: '-bottom-2.5 left-1/2 -translate-x-1/2 w-10 h-5 cursor-ns-resize',
                      barCls: 'w-6 h-[3px] rounded-full bg-white shadow',
                    },
                    {
                      id: 'w',
                      cls: 'top-1/2 -left-2.5 -translate-y-1/2 w-5 h-10 cursor-ew-resize',
                      barCls: 'h-6 w-[3px] rounded-full bg-white shadow',
                    },
                    {
                      id: 'e',
                      cls: 'top-1/2 -right-2.5 -translate-y-1/2 w-5 h-10 cursor-ew-resize',
                      barCls: 'h-6 w-[3px] rounded-full bg-white shadow',
                    },
                  ] as const
                ).map((edge) => (
                  <button
                    key={edge.id}
                    type="button"
                    aria-label={`Resize crop ${edge.id.toUpperCase()}`}
                    onPointerDown={(e) => startCropDrag(e, edge.id)}
                    onPointerMove={moveCropDrag}
                    onPointerUp={endCropDrag}
                    onPointerCancel={endCropDrag}
                    className={`absolute touch-none flex items-center justify-center bg-transparent border-0 p-0 ${edge.cls}`}
                  >
                    <span className={`pointer-events-none block ${edge.barCls}`} />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Inline export error if any */}
        {loadError && loadedImg && (
          <div className="px-4 sm:px-5 py-2 bg-red-500/15 border-t border-red-400/25 text-[11px] text-red-200">
            {loadError}
          </div>
        )}

        {/* Tool Tabs & Controls */}
        <div className="border-t border-white/10 bg-[#140F15] px-4 sm:px-5 pt-3 pb-4 space-y-3.5">
          {/* Segmented Tabs */}
          <div className="flex items-center justify-center gap-1.5">
            {(
              [
                { id: 'crop', label: 'Crop', Icon: Crop },
                { id: 'transform', label: 'Rotate & Flip', Icon: RotateCw },
                { id: 'adjust', label: 'Filters & Tone', Icon: SlidersHorizontal },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-white/16 border-white/30 text-white'
                      : 'bg-white/[0.03] border-white/10 text-white/65 hover:text-white hover:bg-white/[0.08]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" style={active ? { color: softAccent } : undefined} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab Panel */}
          <div className="min-h-[92px] flex flex-col justify-center">
            {activeTab === 'crop' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {ASPECT_PRESETS.map((preset) => {
                    const active = editorState.aspectId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectAspect(preset.id)}
                        className={`h-7 px-3 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'text-white border-white/40'
                            : 'bg-white/[0.05] border-white/12 text-white/70 hover:text-white hover:bg-white/10'
                        }`}
                        style={
                          active
                            ? { backgroundColor: accent, color: contrastOnAccent }
                            : undefined
                        }
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-3 max-w-md mx-auto w-full">
                  <span className="inline-flex items-center gap-1 text-[11px] text-white/70 shrink-0 w-16">
                    <ZoomIn className="w-3.5 h-3.5" />
                    <span>Zoom</span>
                  </span>
                  <input
                    type="range"
                    aria-label="Zoom image"
                    min={1}
                    max={3}
                    step={0.02}
                    value={editorState.zoom}
                    onChange={(e) =>
                      setEditorState((prev) => ({
                        ...prev,
                        zoom: Number(e.target.value),
                      }))
                    }
                    style={{ accentColor: accent }}
                    className="flex-1 h-1.5 rounded-full cursor-pointer"
                  />
                  <button
                    type="button"
                    title="Reset zoom"
                    onClick={() => commitState((prev) => ({ ...prev, zoom: 1 }))}
                    className="text-[11px] font-mono-tabular text-white/85 hover:text-white w-11 text-right cursor-pointer"
                  >
                    {editorState.zoom.toFixed(2)}×
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'transform' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleRotate90(-90)}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-white/[0.07] hover:bg-white/14 border border-white/14 text-xs font-medium text-white cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Left 90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRotate90(90)}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-white/[0.07] hover:bg-white/14 border border-white/14 text-xs font-medium text-white cursor-pointer transition-colors"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Right 90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => commitState((prev) => ({ ...prev, flipX: !prev.flipX }))}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                      editorState.flipX
                        ? 'bg-white/20 border-white/40 text-white'
                        : 'bg-white/[0.07] hover:bg-white/14 border-white/14 text-white'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                    <span>Flip H</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => commitState((prev) => ({ ...prev, flipY: !prev.flipY }))}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                      editorState.flipY
                        ? 'bg-white/20 border-white/40 text-white'
                        : 'bg-white/[0.07] hover:bg-white/14 border-white/14 text-white'
                    }`}
                  >
                    <FlipVertical2 className="w-3.5 h-3.5" />
                    <span>Flip V</span>
                  </button>
                </div>

                <div className="flex items-center gap-3 max-w-md mx-auto w-full">
                  <span className="text-[11px] text-white/70 shrink-0 w-16">
                    Straighten
                  </span>
                  <input
                    type="range"
                    aria-label="Straighten angle"
                    min={-45}
                    max={45}
                    step={0.5}
                    value={editorState.straighten}
                    onChange={(e) =>
                      setEditorState((prev) => ({
                        ...prev,
                        straighten: Number(e.target.value),
                      }))
                    }
                    style={{ accentColor: accent }}
                    className="flex-1 h-1.5 rounded-full cursor-pointer"
                  />
                  <button
                    type="button"
                    title="Reset angle"
                    onClick={() => commitState((prev) => ({ ...prev, straighten: 0 }))}
                    className="text-[11px] font-mono-tabular text-white/85 hover:text-white w-11 text-right cursor-pointer"
                  >
                    {editorState.straighten > 0 ? '+' : ''}
                    {editorState.straighten.toFixed(1)}°
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'adjust' && (
              <div className="space-y-3">
                {/* One-tap Filter Presets */}
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {FILTER_PRESETS.map((preset) => {
                    const active = editorState.presetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          commitState((prev) => ({
                            ...prev,
                            presetId: preset.id,
                            adjust: { ...preset.adjust },
                          }))
                        }
                        className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'text-white border-white/40'
                            : 'bg-white/[0.05] border-white/12 text-white/70 hover:text-white hover:bg-white/10'
                        }`}
                        style={
                          active
                            ? { backgroundColor: accent, color: contrastOnAccent }
                            : undefined
                        }
                      >
                        {preset.id !== 'original' && active && (
                          <Sparkles className="w-3 h-3" />
                        )}
                        <span>{preset.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Tone Sliders */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2">
                  {(
                    [
                      {
                        key: 'brightness',
                        label: 'Brightness',
                        min: 50,
                        max: 150,
                        neutral: 100,
                        fmt: (v: number) => `${Math.round(v - 100) > 0 ? '+' : ''}${Math.round(v - 100)}`,
                      },
                      {
                        key: 'contrast',
                        label: 'Contrast',
                        min: 50,
                        max: 150,
                        neutral: 100,
                        fmt: (v: number) => `${Math.round(v - 100) > 0 ? '+' : ''}${Math.round(v - 100)}`,
                      },
                      {
                        key: 'saturation',
                        label: 'Saturation',
                        min: 0,
                        max: 200,
                        neutral: 100,
                        fmt: (v: number) => `${Math.round(v - 100) > 0 ? '+' : ''}${Math.round(v - 100)}`,
                      },
                      {
                        key: 'warmth',
                        label: 'Warmth',
                        min: -50,
                        max: 50,
                        neutral: 0,
                        fmt: (v: number) => `${Math.round(v) > 0 ? '+' : ''}${Math.round(v)}`,
                      },
                    ] as const
                  ).map((item) => (
                    <div key={item.key} className="flex items-center gap-2.5">
                      <span className="text-[11px] text-white/70 w-[68px] shrink-0">
                        {item.label}
                      </span>
                      <input
                        type="range"
                        aria-label={item.label}
                        min={item.min}
                        max={item.max}
                        step={1}
                        value={editorState.adjust[item.key]}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setEditorState((prev) => ({
                            ...prev,
                            presetId: 'custom',
                            adjust: {
                              ...prev.adjust,
                              [item.key]: val,
                            },
                          }));
                        }}
                        style={{ accentColor: accent }}
                        className="flex-1 h-1.5 rounded-full cursor-pointer"
                      />
                      <button
                        type="button"
                        title={`Reset ${item.label.toLowerCase()}`}
                        onClick={() =>
                          commitState((prev) => ({
                            ...prev,
                            presetId: 'custom',
                            adjust: { ...prev.adjust, [item.key]: item.neutral },
                          }))
                        }
                        className="text-[11px] font-mono-tabular text-white/80 hover:text-white w-8 text-right cursor-pointer"
                      >
                        {item.fmt(editorState.adjust[item.key])}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Footer Action Row */}
          <div className="pt-2 border-t border-white/10 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={applying}
              className="h-9 px-4 rounded-xl bg-white/[0.06] hover:bg-white/12 border border-white/15 text-xs font-medium text-white cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!loadedImg || applying}
              onClick={() => void handleApply()}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-semibold shadow-lg disabled:opacity-45 cursor-pointer transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: accent,
                color: contrastOnAccent,
              }}
            >
              <Check className="w-3.5 h-3.5" />
              <span>{applying ? 'Applying…' : 'Apply Edits'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
