import {
  Eraser,
  GripVertical,
  Highlighter,
  Minimize2,
  MousePointer2,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

export type AnnotationTool = 'select' | 'pen' | 'highlighter' | 'eraser';
export type MarkerColor = 'green' | 'red' | 'blue' | 'black';
export type TipSize = 'fine' | 'medium' | 'thick';

interface DocPoint {
  x: number;
  y: number;
}

interface AnnotationStroke {
  id: number;
  tool: Exclude<AnnotationTool, 'select'>;
  color: string;
  size: number;
  points: DocPoint[];
}

interface PlumonesOverlayProps {
  /** Only enabled inside Projection Mode (isBoardMode === true) */
  enabled: boolean;
  /** Whether the floating Plumones toolbar is visible */
  open: boolean;
  /** Close callback (must return to select mode) */
  onClose: () => void;
  /** Changing this ID automatically clears all strokes */
  scenarioId: string;
}

const MARKER_COLORS: Array<{ id: MarkerColor; label: string; hex: string; swatchClass: string }> = [
  { id: 'green', label: 'Verde', hex: '#16a34a', swatchClass: 'bg-green-600' },
  { id: 'red', label: 'Rojo', hex: '#dc2626', swatchClass: 'bg-red-600' },
  { id: 'blue', label: 'Azul', hex: '#2563eb', swatchClass: 'bg-blue-600' },
  { id: 'black', label: 'Negro', hex: '#0f172a', swatchClass: 'bg-slate-950' },
];

const TIP_SIZES: Record<
  TipSize,
  { label: string; pen: number; highlighter: number; eraser: number; dotPx: number }
> = {
  fine: { label: 'Fina', pen: 3, highlighter: 14, eraser: 16, dotPx: 6 },
  medium: { label: 'Media', pen: 6, highlighter: 24, eraser: 28, dotPx: 10 },
  thick: { label: 'Gruesa', pen: 11, highlighter: 38, eraser: 46, dotPx: 14 },
};

const HIGHLIGHTER_COLOR = '#fde047';
const HIGHLIGHTER_ALPHA = 0.38;

function getStrokeWidth(tool: Exclude<AnnotationTool, 'select'>, tip: TipSize): number {
  const cfg = TIP_SIZES[tip];
  if (tool === 'highlighter') return cfg.highlighter;
  if (tool === 'eraser') return cfg.eraser;
  return cfg.pen;
}

/**
 * Traces a smooth path through document-space points using midpoint quadratic Bézier curves.
 */
function traceSmoothPath(ctx: CanvasRenderingContext2D, points: DocPoint[]) {
  if (points.length === 0) return;
  if (points.length === 1) {
    ctx.moveTo(points[0].x, points[0].y);
    ctx.lineTo(points[0].x + 0.01, points[0].y + 0.01);
    return;
  }
  ctx.moveTo(points[0].x, points[0].y);
  if (points.length === 2) {
    ctx.lineTo(points[1].x, points[1].y);
    return;
  }
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) * 0.5;
    const midY = (points[i].y + points[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
}

/**
 * Renders one stroke onto targetCtx.
 * Highlighter strokes are drawn fully opaque on scratchCanvas first and composited once
 * with uniform alpha so self-intersections NEVER create dark overlapping blotches.
 */
function renderStroke(
  targetCtx: CanvasRenderingContext2D,
  stroke: AnnotationStroke,
  scratchCanvas: HTMLCanvasElement,
  dpr: number,
  scrollX: number,
  scrollY: number,
) {
  if (stroke.points.length === 0) return;

  if (stroke.tool === 'highlighter') {
    if (
      scratchCanvas.width !== targetCtx.canvas.width ||
      scratchCanvas.height !== targetCtx.canvas.height
    ) {
      scratchCanvas.width = targetCtx.canvas.width;
      scratchCanvas.height = targetCtx.canvas.height;
    }
    const sCtx = scratchCanvas.getContext('2d');
    if (!sCtx) return;

    sCtx.save();
    sCtx.setTransform(1, 0, 0, 1, 0, 0);
    sCtx.clearRect(0, 0, scratchCanvas.width, scratchCanvas.height);
    sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sCtx.translate(-scrollX, -scrollY);
    sCtx.globalCompositeOperation = 'source-over';
    sCtx.globalAlpha = 1;
    sCtx.strokeStyle = stroke.color;
    sCtx.lineWidth = stroke.size;
    sCtx.lineCap = 'round';
    sCtx.lineJoin = 'round';
    sCtx.beginPath();
    traceSmoothPath(sCtx, stroke.points);
    sCtx.stroke();
    sCtx.restore();

    targetCtx.save();
    targetCtx.setTransform(1, 0, 0, 1, 0, 0);
    targetCtx.globalCompositeOperation = 'source-over';
    targetCtx.globalAlpha = HIGHLIGHTER_ALPHA;
    targetCtx.drawImage(scratchCanvas, 0, 0);
    targetCtx.restore();
    return;
  }

  targetCtx.save();
  targetCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  targetCtx.translate(-scrollX, -scrollY);
  targetCtx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
  targetCtx.globalAlpha = 1;
  targetCtx.strokeStyle = stroke.tool === 'eraser' ? '#000000' : stroke.color;
  targetCtx.lineWidth = stroke.size;
  targetCtx.lineCap = 'round';
  targetCtx.lineJoin = 'round';
  targetCtx.beginPath();
  traceSmoothPath(targetCtx, stroke.points);
  targetCtx.stroke();
  targetCtx.restore();
}

export function PlumonesOverlay({
  enabled,
  open,
  onClose,
  scenarioId,
}: PlumonesOverlayProps) {
  const [activeTool, setActiveTool] = useState<AnnotationTool>('pen');
  const [markerColor, setMarkerColor] = useState<MarkerColor>('red');
  const [tipSize, setTipSize] = useState<TipSize>('medium');
  const [collapsed, setCollapsed] = useState(false);
  const [strokeCount, setStrokeCount] = useState(0);
  const [toolbarPos, setToolbarPos] = useState<{ x: number; y: number }>({ x: 14, y: 68 });
  const [eraserCursor, setEraserCursor] = useState<{ x: number; y: number } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scratchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);

  const strokesRef = useRef<AnnotationStroke[]>([]);
  const activeStrokeRef = useRef<AnnotationStroke | null>(null);
  const nextIdRef = useRef(1);
  const drawingPointerIdRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const dprRef = useRef(1);
  const sizeRef = useRef({ cssW: 0, cssH: 0 });
  const lastScenarioRef = useRef(scenarioId);
  const prevOpenRef = useRef(open);

  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  const ensureOffscreenCanvases = useCallback(() => {
    if (!baseCanvasRef.current) {
      baseCanvasRef.current = document.createElement('canvas');
    }
    if (!scratchCanvasRef.current) {
      scratchCanvasRef.current = document.createElement('canvas');
    }
    return { base: baseCanvasRef.current, scratch: scratchCanvasRef.current };
  }, []);

  const compositeFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { base, scratch } = ensureOffscreenCanvases();

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (base.width > 0 && base.height > 0) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(base, 0, 0);
    }
    ctx.restore();

    const active = activeStrokeRef.current;
    if (active) {
      renderStroke(ctx, active, scratch, dprRef.current, window.scrollX, window.scrollY);
    }
  }, [ensureOffscreenCanvases]);

  const rebuildBaseCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { base, scratch } = ensureOffscreenCanvases();
    if (base.width !== canvas.width || base.height !== canvas.height) {
      base.width = canvas.width;
      base.height = canvas.height;
    }
    const bCtx = base.getContext('2d');
    if (!bCtx) return;

    bCtx.save();
    bCtx.setTransform(1, 0, 0, 1, 0, 0);
    bCtx.clearRect(0, 0, base.width, base.height);
    bCtx.restore();

    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const dpr = dprRef.current;

    for (const stroke of strokesRef.current) {
      renderStroke(bCtx, stroke, scratch, dpr, scrollX, scrollY);
    }
    compositeFrame();
  }, [compositeFrame, ensureOffscreenCanvases]);

  const scheduleComposite = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      compositeFrame();
    });
  }, [compositeFrame]);

  const syncCanvasDimensions = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width);
    const cssH = Math.max(1, rect.height);
    const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));

    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));

    dprRef.current = dpr;
    sizeRef.current = { cssW, cssH };

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    rebuildBaseCanvas();
  }, [rebuildBaseCanvas]);

  const clampToolbarPos = useCallback((x: number, y: number) => {
    const el = toolbarRef.current;
    const w = el?.offsetWidth || 260;
    const h = el?.offsetHeight || 56;
    const margin = 8;
    const vw = window.visualViewport?.width || window.innerWidth;
    const vh = window.visualViewport?.height || window.innerHeight;
    return {
      x: Math.max(margin, Math.min(Math.max(margin, vw - w - margin), x)),
      y: Math.max(margin, Math.min(Math.max(margin, vh - h - margin), y)),
    };
  }, []);

  const clearAllStrokes = useCallback(() => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    drawingPointerIdRef.current = null;
    setStrokeCount(0);
    rebuildBaseCanvas();
  }, [rebuildBaseCanvas]);

  const handleUndo = useCallback(() => {
    if (strokesRef.current.length === 0) return;
    strokesRef.current = strokesRef.current.slice(0, -1);
    setStrokeCount(strokesRef.current.length);
    rebuildBaseCanvas();
  }, [rebuildBaseCanvas]);

  // Clear all strokes when exiting Projection Mode
  useEffect(() => {
    if (!enabled) {
      strokesRef.current = [];
      activeStrokeRef.current = null;
      drawingPointerIdRef.current = null;
      setStrokeCount(0);
      setActiveTool('select');
      setCollapsed(false);
      setEraserCursor(null);
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.setTransform(1, 0, 0, 1, 0, 0);
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
      if (baseCanvasRef.current) {
        const bCtx = baseCanvasRef.current.getContext('2d');
        bCtx?.setTransform(1, 0, 0, 1, 0, 0);
        bCtx?.clearRect(0, 0, baseCanvasRef.current.width, baseCanvasRef.current.height);
      }
    }
  }, [enabled]);

  // Clear all strokes when changing exercise/scenario
  useEffect(() => {
    if (lastScenarioRef.current !== scenarioId) {
      lastScenarioRef.current = scenarioId;
      clearAllStrokes();
    }
  }, [scenarioId, clearAllStrokes]);

  // When Plumones opens, ensure it is expanded and ready to draw (defaults to pen);
  // when closed, immediately revert to select mode so the user can interact while keeping ink
  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setCollapsed(false);
      setActiveTool((prev) => (prev === 'select' ? 'pen' : prev));
    } else if (!open && prevOpenRef.current) {
      setActiveTool('select');
      setEraserCursor(null);
      activeStrokeRef.current = null;
      drawingPointerIdRef.current = null;
    }
    prevOpenRef.current = open;
  }, [open]);

  // Sync canvas DPR/size on resize, zoom, visualViewport changes & document scroll
  useEffect(() => {
    if (!enabled) return;

    syncCanvasDimensions();

    const onResize = () => {
      syncCanvasDimensions();
      setToolbarPos((prev) => clampToolbarPos(prev.x, prev.y));
    };

    const onScroll = () => {
      rebuildBaseCanvas();
    };

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    const vv = window.visualViewport;
    vv?.addEventListener('resize', onResize);
    vv?.addEventListener('scroll', onScroll);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll);
      vv?.removeEventListener('resize', onResize);
      vv?.removeEventListener('scroll', onScroll);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [enabled, syncCanvasDimensions, rebuildBaseCanvas, clampToolbarPos]);

  // Re-clamp toolbar whenever collapse state changes
  useEffect(() => {
    if (!enabled || !open) return;
    const id = window.requestAnimationFrame(() => {
      setToolbarPos((prev) => clampToolbarPos(prev.x, prev.y));
    });
    return () => window.cancelAnimationFrame(id);
  }, [enabled, open, collapsed, clampToolbarPos]);

  // Convert pointer client coords to zoom-proof document coordinates
  const toDocPoint = useCallback((clientX: number, clientY: number): DocPoint => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return { x: clientX + window.scrollX, y: clientY + window.scrollY };
    }
    const rect = canvas.getBoundingClientRect();
    const { cssW, cssH } = sizeRef.current;
    const scaleX = rect.width > 0 ? cssW / rect.width : 1;
    const scaleY = rect.height > 0 ? cssH / rect.height : 1;
    return {
      x: (clientX - rect.left) * scaleX + window.scrollX,
      y: (clientY - rect.top) * scaleY + window.scrollY,
    };
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!enabled || activeTool === 'select') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    e.preventDefault();
    e.stopPropagation();
    drawingPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);

    const pt = toDocPoint(e.clientX, e.clientY);
    const colorHex =
      activeTool === 'highlighter'
        ? HIGHLIGHTER_COLOR
        : MARKER_COLORS.find((c) => c.id === markerColor)?.hex ?? '#dc2626';

    const newStroke: AnnotationStroke = {
      id: nextIdRef.current++,
      tool: activeTool,
      color: colorHex,
      size: getStrokeWidth(activeTool, tipSize),
      points: [pt],
    };
    activeStrokeRef.current = newStroke;

    if (activeTool === 'eraser') {
      setEraserCursor({ x: e.clientX, y: e.clientY });
    }
    scheduleComposite();
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTool === 'eraser') {
      setEraserCursor({ x: e.clientX, y: e.clientY });
    }

    if (drawingPointerIdRef.current !== e.pointerId) return;
    const active = activeStrokeRef.current;
    if (!active) return;

    e.preventDefault();
    const native = e.nativeEvent as PointerEvent;
    const samples =
      typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [native];

    for (const sample of samples.length > 0 ? samples : [native]) {
      const pt = toDocPoint(sample.clientX, sample.clientY);
      const last = active.points[active.points.length - 1];
      const dx = pt.x - last.x;
      const dy = pt.y - last.y;
      // Ignore sub-pixel jitter while preserving smooth stylus curves
      if (dx * dx + dy * dy >= 0.64) {
        active.points.push(pt);
      }
    }
    scheduleComposite();
  };

  const finishStroke = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (drawingPointerIdRef.current !== e.pointerId) return;
      drawingPointerIdRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore if capture already released
        }
      }

      const active = activeStrokeRef.current;
      activeStrokeRef.current = null;
      if (active && active.points.length > 0) {
        strokesRef.current = [...strokesRef.current, active];
        setStrokeCount(strokesRef.current.length);
        const { base, scratch } = ensureOffscreenCanvases();
        const bCtx = base.getContext('2d');
        if (bCtx) {
          renderStroke(bCtx, active, scratch, dprRef.current, window.scrollX, window.scrollY);
        }
        compositeFrame();
      }
    },
    [compositeFrame, ensureOffscreenCanvases],
  );

  // Toolbar dragging handlers (zoom-safe delta via client coords)
  const handleGripPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: toolbarPos.x,
      originY: toolbarPos.y,
      moved: false,
    };
  };

  const handleGripPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (Math.abs(dx) + Math.abs(dy) > 3) {
      drag.moved = true;
    }
    setToolbarPos(clampToolbarPos(drag.originX + dx, drag.originY + dy));
  };

  const handleGripPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handleCloseToolbar = () => {
    setActiveTool('select');
    setEraserCursor(null);
    onClose();
  };

  if (!enabled) return null;

  const isDrawingMode = activeTool !== 'select';
  const currentEraserPx = TIP_SIZES[tipSize].eraser;

  return (
    <>
      {/* Full-viewport ink-only canvas anchored to document coordinates.
          Sits above 3D scene/drawer/dock (z-[35]) and BELOW top projector bar (z-40),
          Plumones toolbar (z-[45]), and all catalog/modals (z-50). */}
      <canvas
        ref={canvasRef}
        aria-label="Lienzo de anotaciones Plumones"
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
        onPointerLeave={() => setEraserCursor(null)}
        className={`fixed inset-0 w-full h-full z-[35] select-none ${
          isDrawingMode
            ? `pointer-events-auto touch-none ${
                activeTool === 'eraser' ? 'cursor-none' : 'cursor-crosshair'
              }`
            : 'pointer-events-none'
        }`}
      />

      {/* Live Eraser Diameter Ring */}
      {isDrawingMode && activeTool === 'eraser' && eraserCursor && (
        <div
          className="pointer-events-none fixed z-[36] rounded-full border-2 border-slate-900 bg-white/40 shadow-[0_0_0_1px_rgba(255,255,255,0.9)] -translate-x-1/2 -translate-y-1/2"
          style={{
            left: eraserCursor.x,
            top: eraserCursor.y,
            width: currentEraserPx,
            height: currentEraserPx,
          }}
        />
      )}

      {/* Draggable Floating Plumones Toolbar */}
      {open && (
        <div
          ref={toolbarRef}
          role="toolbar"
          aria-label="Barra flotante de anotaciones Plumones"
          className="fixed z-[45] select-none touch-none"
          style={{ left: toolbarPos.x, top: toolbarPos.y }}
        >
          {collapsed ? (
            <div className="flex items-center gap-1 rounded-2xl border-2 border-yellow-400 bg-yellow-300 text-slate-950 shadow-[0_8px_28px_rgba(0,0,0,0.32)] ring-2 ring-yellow-400/50 p-1">
              <button
                type="button"
                onPointerDown={handleGripPointerDown}
                onPointerMove={handleGripPointerMove}
                onPointerUp={handleGripPointerUp}
                onPointerCancel={handleGripPointerUp}
                className="inline-flex items-center justify-center w-7 h-8 rounded-xl hover:bg-yellow-400/70 cursor-grab active:cursor-grabbing"
                title="Arrastrar botón Plumones"
                aria-label="Arrastrar barra Plumones"
              >
                <GripVertical className="w-4 h-4 text-slate-800" />
              </button>
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-500/90 text-slate-950 text-xs font-extrabold tracking-tight transition-colors"
                title="Desplegar barra Plumones"
              >
                <Highlighter className="w-4 h-4 shrink-0" />
                <span>Plumones</span>
                {strokeCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-slate-950 text-yellow-300 text-[10px] font-bold">
                    {strokeCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={handleCloseToolbar}
                className="inline-flex items-center justify-center w-7 h-8 rounded-xl hover:bg-yellow-400/70 text-slate-900"
                title="Cerrar Plumones y volver a Seleccionar"
                aria-label="Cerrar Plumones"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 max-w-[min(94vw,760px)] rounded-2xl border-2 border-yellow-400 bg-slate-950/92 backdrop-blur-md text-white shadow-[0_12px_36px_rgba(0,0,0,0.45)] ring-2 ring-yellow-400/40 px-2 py-1.5">
              {/* Drag Grip Handle + Title */}
              <button
                type="button"
                onPointerDown={handleGripPointerDown}
                onPointerMove={handleGripPointerMove}
                onPointerUp={handleGripPointerUp}
                onPointerCancel={handleGripPointerUp}
                className="inline-flex items-center gap-1 h-9 px-1.5 rounded-xl bg-yellow-400/20 border border-yellow-400/70 text-yellow-300 hover:bg-yellow-400/30 cursor-grab active:cursor-grabbing shrink-0"
                title="Arrastrar para mover la barra a cualquier lugar"
                aria-label="Agarradera para mover barra Plumones"
              >
                <GripVertical className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline text-[11px] font-extrabold tracking-wide uppercase">
                  Plumones
                </span>
              </button>

              {/* Select / Interact Toggle */}
              <button
                type="button"
                onClick={() => {
                  setActiveTool('select');
                  setEraserCursor(null);
                }}
                aria-pressed={activeTool === 'select'}
                className={`inline-flex items-center gap-1 h-9 px-2.5 rounded-xl border text-xs font-bold transition-colors shrink-0 ${
                  activeTool === 'select'
                    ? 'bg-sky-500 border-sky-300 text-white shadow-sm'
                    : 'bg-slate-800/90 border-slate-600 text-slate-200 hover:bg-slate-700'
                }`}
                title="Seleccionar e interactuar con la app sin perder tus trazos"
              >
                <MousePointer2 className="w-4 h-4 shrink-0" />
                <span className="hidden md:inline">Seleccionar</span>
              </button>

              <span className="h-6 w-px bg-slate-700 shrink-0" />

              {/* 4 Classic Marker Colors */}
              <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Colores de plumón">
                {MARKER_COLORS.map((color) => {
                  const selected = activeTool === 'pen' && markerColor === color.id;
                  return (
                    <button
                      key={color.id}
                      type="button"
                      onClick={() => {
                        setMarkerColor(color.id);
                        setActiveTool('pen');
                        setEraserCursor(null);
                      }}
                      aria-label={`Plumón ${color.label}`}
                      aria-pressed={selected}
                      title={`Plumón ${color.label}`}
                      className={`inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-all ${
                        selected
                          ? 'border-yellow-300 ring-2 ring-yellow-400/70 bg-slate-800 scale-105'
                          : 'border-slate-700 bg-slate-900 hover:bg-slate-800'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-full ${color.swatchClass} ${
                          color.id === 'black' ? 'ring-1 ring-slate-300' : 'ring-1 ring-white/40'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Translucent Yellow Highlighter */}
              <button
                type="button"
                onClick={() => {
                  setActiveTool('highlighter');
                  setEraserCursor(null);
                }}
                aria-pressed={activeTool === 'highlighter'}
                className={`inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl border text-xs font-bold transition-all shrink-0 ${
                  activeTool === 'highlighter'
                    ? 'bg-yellow-300 border-yellow-200 text-slate-950 ring-2 ring-yellow-400/70 shadow-sm'
                    : 'bg-yellow-400/15 border-yellow-400/70 text-yellow-200 hover:bg-yellow-400/25'
                }`}
                title="Marcatextos amarillo translúcido de trazo continuo uniforme"
              >
                <Highlighter className="w-4 h-4 shrink-0" />
                <span className="hidden lg:inline">Marcatextos</span>
              </button>

              <span className="h-6 w-px bg-slate-700 shrink-0" />

              {/* 3 Tip Thicknesses (Fina, Media, Gruesa) */}
              <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Grosor de punta">
                {(['fine', 'medium', 'thick'] as TipSize[]).map((sz) => {
                  const cfg = TIP_SIZES[sz];
                  const selected = tipSize === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setTipSize(sz)}
                      aria-label={`Punta ${cfg.label}`}
                      aria-pressed={selected}
                      title={`Punta ${cfg.label}`}
                      className={`inline-flex items-center justify-center w-9 h-9 rounded-xl border transition-colors ${
                        selected
                          ? 'bg-yellow-400/25 border-yellow-300 text-yellow-200'
                          : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <span
                        className="rounded-full bg-current"
                        style={{ width: cfg.dotPx, height: cfg.dotPx }}
                      />
                    </button>
                  );
                })}
              </div>

              <span className="h-6 w-px bg-slate-700 shrink-0" />

              {/* Eraser (ink-only) */}
              <button
                type="button"
                onClick={() => setActiveTool('eraser')}
                aria-pressed={activeTool === 'eraser'}
                className={`inline-flex items-center gap-1 h-9 px-2.5 rounded-xl border text-xs font-bold transition-colors shrink-0 ${
                  activeTool === 'eraser'
                    ? 'bg-rose-500 border-rose-300 text-white ring-2 ring-rose-400/60'
                    : 'bg-slate-800/90 border-slate-600 text-slate-200 hover:bg-slate-700'
                }`}
                title="Goma (borra únicamente la tinta sin afectar el fondo)"
              >
                <Eraser className="w-4 h-4 shrink-0" />
                <span className="hidden lg:inline">Goma</span>
              </button>

              {/* Undo Last Stroke */}
              <button
                type="button"
                onClick={handleUndo}
                disabled={strokeCount === 0}
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-600 bg-slate-800/90 text-slate-100 hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed transition-colors shrink-0"
                title="Deshacer último trazo"
                aria-label="Deshacer último trazo"
              >
                <Undo2 className="w-4 h-4" />
              </button>

              {/* Trash All Strokes */}
              <button
                type="button"
                onClick={clearAllStrokes}
                disabled={strokeCount === 0}
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-rose-700/80 bg-rose-950/70 text-rose-200 hover:bg-rose-900 disabled:opacity-35 disabled:cursor-not-allowed transition-colors shrink-0"
                title="Borrar todos los trazos"
                aria-label="Borrar todos los trazos"
              >
                <Trash2 className="w-4 h-4" />
              </button>

              <span className="h-6 w-px bg-slate-700 shrink-0" />

              {/* Collapse to Compact Yellow Button */}
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                className="inline-flex items-center justify-center w-8 h-9 rounded-xl border border-yellow-400/60 bg-yellow-400/15 text-yellow-200 hover:bg-yellow-400/25 transition-colors shrink-0"
                title="Plegar barra a botón compacto"
                aria-label="Plegar barra Plumones"
              >
                <Minimize2 className="w-4 h-4" />
              </button>

              {/* Close (returns to Select Mode) */}
              <button
                type="button"
                onClick={handleCloseToolbar}
                className="inline-flex items-center justify-center w-8 h-9 rounded-xl border border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors shrink-0"
                title="Cerrar barra Plumones (vuelve al modo Seleccionar)"
                aria-label="Cerrar barra Plumones"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
