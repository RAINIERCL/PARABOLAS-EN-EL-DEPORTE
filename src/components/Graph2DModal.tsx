import { Compass, EyeOff, Maximize, Maximize2, Minimize, MousePointerClick, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { evaluateSlope, evaluateY, fmt2 } from '../math/quadraticMath';
import type { AnalysisToggles, QuadraticAnalysis, ScenarioPreset } from '../types/quadratic';
import { MathFormula, toLatexCanonical, toLatexGeneral } from './MathFormula';

interface Graph2DModalProps {
  open: boolean;
  onClose: () => void;
  scenario: ScenarioPreset;
  analysis: QuadraticAnalysis;
  toggles: AnalysisToggles;
  isDark: boolean;
  explorerX: number;
  onSelectExplorerX: (x: number) => void;
  pinnedXs: number[];
  onPinnedXsChange: React.Dispatch<React.SetStateAction<number[]>>;
  onOpenGeoGebra?: () => void;
  showEquation?: boolean;
}

interface ViewBox {
  cx: number;
  cy: number;
  scale: number; // pixels per meter
}

interface PlacedBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

function niceStep(rawStep: number): number {
  const pow = Math.pow(10, Math.floor(Math.log10(Math.max(1e-6, rawStep))));
  const frac = rawStep / pow;
  if (frac <= 1.5) return 1 * pow;
  if (frac <= 3.5) return 2 * pow;
  if (frac <= 7.5) return 5 * pow;
  return 10 * pow;
}

export function Graph2DModal({
  open,
  onClose,
  scenario,
  analysis,
  toggles,
  isDark,
  explorerX,
  onSelectExplorerX,
  pinnedXs,
  onPinnedXsChange,
  onOpenGeoGebra,
  showEquation = true,
}: Graph2DModalProps) {
  const modalWrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inspectX, setInspectX] = useState<number>(explorerX);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [view, setView] = useState<ViewBox>({ cx: 10, cy: 4, scale: 26 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [canvasRevision, setCanvasRevision] = useState(0);

  const wasOpenRef = useRef(false);
  const enteredNativeFsRef = useRef(false);
  const lastScenarioIdRef = useRef(scenario.id);
  const latestAnalysisRef = useRef(analysis);
  const latestBoundsRef = useRef(scenario.defaultBounds);
  const latestExplorerXRef = useRef(explorerX);
  const lastContainerSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const lastDeletedAtRef = useRef(0);
  const lastTouchTapRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });
  latestAnalysisRef.current = analysis;
  latestBoundsRef.current = scenario.defaultBounds;
  latestExplorerXRef.current = explorerX;

  const fitToParabola = useCallback(() => {
    const an = latestAnalysisRef.current;
    const b = latestBoundsRef.current;
    const canvas = canvasRef.current;
    const w = canvas?.clientWidth || 780;
    const h = canvas?.clientHeight || 440;
    const minX = Math.min(-2, an.x1 !== null ? Math.floor(an.x1) - 1.5 : -2);
    const maxX = Math.max(b.xMax, Math.ceil(an.xEnd) + 2.5);
    const minY = -2;
    const maxY = Math.max(b.yMax, Math.ceil(an.k) + 2.5);
    const spanX = Math.max(4, maxX - minX);
    const spanY = Math.max(4, maxY - minY);
    const scale = Math.max(8, Math.min((w * 0.86) / spanX, (h * 0.84) / spanY));
    setView({
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      scale,
    });
  }, []);

  // Only fit view when modal transitions closed->open or scenario changes — NEVER on point clicks!
  useEffect(() => {
    const scenarioChanged = lastScenarioIdRef.current !== scenario.id;
    if (scenarioChanged) {
      lastScenarioIdRef.current = scenario.id;
    }

    if (open && (!wasOpenRef.current || scenarioChanged)) {
      wasOpenRef.current = true;
      setInspectX(latestExplorerXRef.current);
      const id = requestAnimationFrame(fitToParabola);
      return () => cancelAnimationFrame(id);
    }

    if (!open) {
      wasOpenRef.current = false;
      setIsFullscreen((prev) => (prev ? false : prev));
      if (enteredNativeFsRef.current && document.fullscreenElement === modalWrapperRef.current) {
        document.exitFullscreen?.().catch(() => {});
      }
      enteredNativeFsRef.current = false;
    }
  }, [open, scenario.id, fitToParabola]);

  const toggleGraphFullscreen = useCallback(() => {
    setIsFullscreen((prev) => {
      const next = !prev;
      const el = modalWrapperRef.current;
      if (next) {
        if (el && !document.fullscreenElement && el.requestFullscreen) {
          enteredNativeFsRef.current = true;
          el.requestFullscreen().catch(() => {
            enteredNativeFsRef.current = false;
          });
        }
      } else if (enteredNativeFsRef.current && document.fullscreenElement === el) {
        enteredNativeFsRef.current = false;
        document.exitFullscreen?.().catch(() => {});
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const onFsChange = () => {
      if (enteredNativeFsRef.current && !document.fullscreenElement) {
        enteredNativeFsRef.current = false;
        setIsFullscreen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          toggleGraphFullscreen();
        }
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, toggleGraphFullscreen]);

  // Trigger redraw cleanly whenever modal/container resizes (e.g., entering/exiting fullscreen)
  useEffect(() => {
    if (!open) return;
    const container = canvasContainerRef.current;
    if (!container) return;
    const ro = new ResizeObserver((entries) => {
      if (entries.length === 0) return;
      const w = Math.round(entries[0].contentRect.width);
      const h = Math.round(entries[0].contentRect.height);
      if (w !== lastContainerSizeRef.current.w || h !== lastContainerSizeRef.current.h) {
        lastContainerSizeRef.current = { w, h };
        setCanvasRevision((r) => r + 1);
      }
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [open]);

  // Draw crisp 2D canvas whenever view, analysis, toggles, inspectX, pinnedXs, or fullscreen change
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cssW = rect.width || canvas.clientWidth || 780;
    const cssH = rect.height || canvas.clientHeight || 440;
    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.setTransform(targetW / cssW, 0, 0, targetH / cssH, 0, 0);

    // High-contrast classroom projector background
    ctx.fillStyle = isDark ? '#0b1120' : '#ffffff';
    ctx.fillRect(0, 0, cssW, cssH);

    const toPxX = (mx: number) => cssW / 2 + (mx - view.cx) * view.scale;
    const toPxY = (my: number) => cssH / 2 - (my - view.cy) * view.scale;

    const worldMinX = view.cx - cssW / (2 * view.scale);
    const worldMaxX = view.cx + cssW / (2 * view.scale);
    const worldMinY = view.cy - cssH / (2 * view.scale);
    const worldMaxY = view.cy + cssH / (2 * view.scale);

    const majorStep = niceStep(78 / view.scale);
    const minorStep = majorStep / 2;

    // Minor grid
    ctx.strokeStyle = isDark ? 'rgba(51, 65, 85, 0.5)' : 'rgba(203, 213, 225, 0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = Math.floor(worldMinX / minorStep) * minorStep; gx <= worldMaxX; gx += minorStep) {
      const px = toPxX(gx);
      ctx.moveTo(px, 0);
      ctx.lineTo(px, cssH);
    }
    for (let gy = Math.floor(worldMinY / minorStep) * minorStep; gy <= worldMaxY; gy += minorStep) {
      const py = toPxY(gy);
      ctx.moveTo(0, py);
      ctx.lineTo(cssW, py);
    }
    ctx.stroke();

    // Bold Major grid for projector legibility
    ctx.strokeStyle = isDark ? 'rgba(100, 116, 139, 0.72)' : 'rgba(148, 163, 184, 0.9)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let gx = Math.floor(worldMinX / majorStep) * majorStep; gx <= worldMaxX; gx += majorStep) {
      const px = toPxX(gx);
      ctx.moveTo(px, 0);
      ctx.lineTo(px, cssH);
    }
    for (let gy = Math.floor(worldMinY / majorStep) * majorStep; gy <= worldMaxY; gy += majorStep) {
      const py = toPxY(gy);
      ctx.moveTo(0, py);
      ctx.lineTo(cssW, py);
    }
    ctx.stroke();

    // Axes X and Y
    const originX = toPxX(0);
    const originY = toPxY(0);
    ctx.strokeStyle = isDark ? '#38bdf8' : '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, originY);
    ctx.lineTo(cssW, originY);
    ctx.moveTo(originX, 0);
    ctx.lineTo(originX, cssH);
    ctx.stroke();

    // Numeric tick labels with crisp background backing
    const tickFontSize = isFullscreen ? 15 : 13.5;
    ctx.font = `700 ${tickFontSize}px "IBM Plex Mono", monospace`;
    const tickPadBg = isDark ? 'rgba(11, 17, 32, 0.88)' : 'rgba(255, 255, 255, 0.92)';
    const tickColor = isDark ? '#f1f5f9' : '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const xLabelY = Math.max(14, Math.min(cssH - 16, originY + 14));
    for (let gx = Math.floor(worldMinX / majorStep) * majorStep; gx <= worldMaxX; gx += majorStep) {
      if (Math.abs(gx) < 1e-4) continue;
      const px = toPxX(gx);
      if (px > 24 && px < cssW - 24) {
        const txt = Number(gx.toFixed(2)).toString();
        const tw = ctx.measureText(txt).width + 8;
        ctx.fillStyle = tickPadBg;
        ctx.fillRect(px - tw / 2, xLabelY - 9, tw, 18);
        ctx.fillStyle = tickColor;
        ctx.fillText(txt, px, xLabelY);
      }
    }

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const yLabelX = Math.max(46, Math.min(cssW - 10, originX - 8));
    for (let gy = Math.floor(worldMinY / majorStep) * majorStep; gy <= worldMaxY; gy += majorStep) {
      if (Math.abs(gy) < 1e-4) continue;
      const py = toPxY(gy);
      if (py > 18 && py < cssH - 18) {
        const txt = Number(gy.toFixed(2)).toString();
        const tw = ctx.measureText(txt).width + 8;
        ctx.fillStyle = tickPadBg;
        ctx.fillRect(yLabelX - tw + 3, py - 9, tw, 18);
        ctx.fillStyle = tickColor;
        ctx.fillText(txt, yLabelX, py);
      }
    }

    const { a, b, c, h, k, x1, xStart, xEnd } = analysis;

    // Extended dashed algebraic curve across full visible viewport
    ctx.save();
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = isDark ? 'rgba(56, 189, 248, 0.5)' : 'rgba(2, 132, 199, 0.45)';
    ctx.lineWidth = isFullscreen ? 2.6 : 2.2;
    ctx.beginPath();
    const samples = 220;
    for (let i = 0; i <= samples; i++) {
      const mx = worldMinX + (i / samples) * (worldMaxX - worldMinX);
      const my = evaluateY(a, b, c, mx);
      const px = toPxX(mx);
      const py = toPxY(my);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // Solid sports trajectory curve [xStart, xEnd]
    ctx.strokeStyle = isDark ? '#38bdf8' : '#0284c7';
    ctx.lineWidth = isFullscreen ? 4.5 : 3.8;
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const mx = xStart + (i / 140) * (xEnd - xStart);
      const my = evaluateY(a, b, c, mx);
      const px = toPxX(mx);
      const py = toPxY(my);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Symmetry axis x = h
    if (toggles.symmetryAxis) {
      const hx = toPxX(h);
      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.strokeStyle = isDark ? '#c084fc' : '#7e22ce';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hx, 0);
      ctx.lineTo(hx, cssH);
      ctx.stroke();
      ctx.restore();
    }

    const placedBoxes: PlacedBox[] = [];
    const overlaps = (box: PlacedBox) =>
      placedBoxes.some(
        (p) =>
          box.x < p.x + p.w + 6 &&
          box.x + box.w + 6 > p.x &&
          box.y < p.y + p.h + 6 &&
          box.y + box.h + 6 > p.y,
      );

    const drawPin = (
      mx: number,
      my: number,
      fill: string,
      stroke: string,
      label: string,
      dyOffset = -24,
      radius = 6,
      preferAlternate = 0,
    ) => {
      const px = toPxX(mx);
      const py = toPxY(my);
      if (px < -30 || px > cssW + 30 || py < -30 || py > cssH + 30) return;

      const pinFontSize = isFullscreen ? 15.5 : 14;
      ctx.font = `700 ${pinFontSize}px "IBM Plex Mono", "Plus Jakarta Sans", sans-serif`;
      const w = ctx.measureText(label).width + 20;
      const hBox = isFullscreen ? 32 : 28;
      const dotR = Math.max(radius, isFullscreen ? 8 : 7);

      // Alternating candidate positions: above, below, diagonal right/left, extended
      const baseSlots: Array<[number, number]> = [
        [0, dyOffset - 4],
        [0, -dyOffset + (dyOffset < 0 ? 8 : -8)],
        [w * 0.56 + 16, -28],
        [-w * 0.56 - 16, -28],
        [w * 0.56 + 16, 30],
        [-w * 0.56 - 16, 30],
        [0, dyOffset - 36],
        [0, -dyOffset + 38],
        [w * 0.64 + 20, -54],
        [-w * 0.64 - 20, 54],
      ];
      const startSlot = Math.abs(preferAlternate) % 4;
      const orderedSlots = [...baseSlots.slice(startSlot), ...baseSlots.slice(0, startSlot)];

      let chosenBx = Math.max(8, Math.min(cssW - w - 8, px - w / 2));
      let chosenBy = Math.max(8, Math.min(cssH - hBox - 8, py + dyOffset - hBox / 2));
      for (const [ox, oy] of orderedSlots) {
        const tryX = Math.max(8, Math.min(cssW - w - 8, px + ox - w / 2));
        const tryY = Math.max(8, Math.min(cssH - hBox - 8, py + oy - hBox / 2));
        if (!overlaps({ x: tryX, y: tryY, w, h: hBox })) {
          chosenBx = tryX;
          chosenBy = tryY;
          break;
        }
      }
      placedBoxes.push({ x: chosenBx, y: chosenBy, w, h: hBox });

      // Crisp leader line from pin dot to label box center when offset diagonally or stacked
      const boxCx = chosenBx + w / 2;
      const boxCy = chosenBy + hBox / 2;
      if (Math.hypot(boxCx - px, boxCy - py) > 18) {
        ctx.save();
        ctx.strokeStyle = fill;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(boxCx, boxCy);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(px, py, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.shadowColor = isDark ? 'rgba(0, 0, 0, 0.55)' : 'rgba(15, 23, 42, 0.16)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = isDark ? '#0f172a' : '#ffffff';
      ctx.strokeStyle = fill;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(chosenBx, chosenBy, w, hBox, 7);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = isDark ? '#ffffff' : '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, chosenBx + w / 2, chosenBy + hBox / 2 + 0.5);
    };

    if (toggles.vertex) {
      drawPin(h, k, '#f59e0b', '#fef08a', `V (${fmt2(h)}, ${fmt2(k)})`, -22);
    }
    if (toggles.roots) {
      drawPin(xEnd, 0, '#10b981', '#a7f3d0', `x₂ = ${fmt2(xEnd)}`, 24);
      if (x1 !== null && !(toggles.yIntercept && Math.abs(x1) < 0.03 && Math.abs(c) < 0.03)) {
        drawPin(x1, 0, '#34d399', '#a7f3d0', `x₁ = ${fmt2(x1)}`, 24);
      }
    }
    if (toggles.yIntercept || Math.abs(c) > 0.01) {
      drawPin(0, c, '#f43f5e', '#fecdd3', `(0, ${fmt2(c)})`, -20);
    }

    // Dynamic pointer point (appears only while pointer is positioned over the graph)
    const activeDynamicX = hoverX;
    if (activeDynamicX !== null) {
      const dynY = evaluateY(a, b, c, activeDynamicX);
      const dynSlope = evaluateSlope(a, b, activeDynamicX);
      const dpx = toPxX(activeDynamicX);
      const dpy = toPxY(dynY);

      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(dpx, originY);
      ctx.lineTo(dpx, dpy);
      ctx.lineTo(originX, dpy);
      ctx.stroke();
      ctx.restore();

      if (toggles.tangentVectors) {
        const spanWorld = Math.max(1.2, 70 / view.scale);
        const t1x = activeDynamicX - spanWorld;
        const t2x = activeDynamicX + spanWorld;
        const t1y = dynY - dynSlope * spanWorld;
        const t2y = dynY + dynSlope * spanWorld;
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(toPxX(t1x), toPxY(t1y));
        ctx.lineTo(toPxX(t2x), toPxY(t2y));
        ctx.stroke();
      }
    }

    // All user-placed fixed points along the parabola (sorted by x)
    const ix = inspectX;
    pinnedXs.forEach((pxVal, index) => {
      const pyVal = evaluateY(a, b, c, pxVal);
      const isFocused = activeDynamicX === null && Math.abs(pxVal - ix) < 1e-4;
      const spx = toPxX(pxVal);
      const spy = toPxY(pyVal);

      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = isDark ? 'rgba(129, 140, 248, 0.55)' : 'rgba(79, 70, 229, 0.45)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(spx, originY);
      ctx.lineTo(spx, spy);
      ctx.stroke();
      ctx.restore();

      drawPin(
        pxVal,
        pyVal,
        isFocused ? '#0284c7' : '#4f46e5',
        isFocused ? '#bae6fd' : '#e0e7ff',
        `P${index + 1} (${fmt2(pxVal)}, ${fmt2(pyVal)})`,
        index % 2 === 0 ? -24 : 26,
        isFocused ? 7.5 : 6,
        index,
      );
    });

    // Draw the dynamic blue point on top whenever pointer is on the graph
    if (activeDynamicX !== null) {
      const dynY = evaluateY(a, b, c, activeDynamicX);
      drawPin(
        activeDynamicX,
        dynY,
        '#06b6d4',
        '#cffafe',
        `(${fmt2(activeDynamicX)}, ${fmt2(dynY)})`,
        -26,
        7.5,
        2,
      );
    }

    ctx.restore();
  }, [open, view, analysis, toggles, isDark, inspectX, hoverX, pinnedXs, isFullscreen, canvasRevision]);

  // Pointer & Wheel + Touch Pinch interactions
  const dragRef = useRef<{
    active: boolean;
    mode: 'pan' | 'dragPoint';
    moved: boolean;
    startX: number;
    startY: number;
    origCx: number;
    origCy: number;
    pinchDist: number | null;
  }>({
    active: false,
    mode: 'pan',
    moved: false,
    startX: 0,
    startY: 0,
    origCx: 0,
    origCy: 0,
    pinchDist: null,
  });

  const resolvePointOnParabola = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return inspectX;
    const rect = canvas.getBoundingClientRect();
    const clickPxX = clientX - rect.left;
    const clickPxY = clientY - rect.top;
    const rawX = view.cx + (clickPxX - rect.width / 2) / view.scale;

    // Search a local horizontal window around the cursor to find the exact closest point
    // on the parabola in screen pixels (prevents steep slopes from jumping vertically above/below cursor)
    const searchHalfW = Math.min(2.2, 42 / Math.max(4, view.scale));
    const steps = 64;
    let bestX = rawX;
    let bestDistPx = Infinity;

    for (let i = 0; i <= steps; i++) {
      const tx = rawX - searchHalfW + (i / steps) * (2 * searchHalfW);
      const ty = evaluateY(analysis.a, analysis.b, analysis.c, tx);
      const px = rect.width / 2 + (tx - view.cx) * view.scale;
      const py = rect.height / 2 - (ty - view.cy) * view.scale;
      const d = Math.hypot(px - clickPxX, py - clickPxY);
      if (d < bestDistPx) {
        bestDistPx = d;
        bestX = tx;
      }
    }

    // Refine around bestX
    const fineHalfW = (2 * searchHalfW) / steps;
    for (let i = 0; i <= 20; i++) {
      const tx = bestX - fineHalfW + (i / 20) * (2 * fineHalfW);
      const ty = evaluateY(analysis.a, analysis.b, analysis.c, tx);
      const px = rect.width / 2 + (tx - view.cx) * view.scale;
      const py = rect.height / 2 - (ty - view.cy) * view.scale;
      const d = Math.hypot(px - clickPxX, py - clickPxY);
      if (d < bestDistPx) {
        bestDistPx = d;
        bestX = tx;
      }
    }

    // If pointer is near the curve (<= 48px), snap to integer ONLY if that exact (intX, y(intX)) is within 8px of cursor
    if (bestDistPx <= 48) {
      const intCand = Math.round(bestX);
      const intY = evaluateY(analysis.a, analysis.b, analysis.c, intCand);
      const intPxX = rect.width / 2 + (intCand - view.cx) * view.scale;
      const intPxY = rect.height / 2 - (intY - view.cy) * view.scale;
      if (Math.hypot(intPxX - clickPxX, intPxY - clickPxY) <= 8) {
        return intCand;
      }
      return Number(bestX.toFixed(2));
    }

    // Otherwise use horizontal pointer X with gentle integer snap (only when <= 6px and <= 0.14u)
    const nearestInt = Math.round(rawX);
    if (Math.abs(rawX - nearestInt) * view.scale <= 6 && Math.abs(rawX - nearestInt) <= 0.14) {
      return nearestInt;
    }
    return Number(rawX.toFixed(2));
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const worldX = view.cx + (mx - rect.width / 2) / view.scale;
    const worldY = view.cy - (my - rect.height / 2) / view.scale;

    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    const nextScale = Math.max(4, Math.min(260, view.scale * factor));
    const nextCx = worldX - (mx - rect.width / 2) / nextScale;
    const nextCy = worldY + (my - rect.height / 2) / nextScale;
    setView({ cx: nextCx, cy: nextCy, scale: nextScale });
  };

  const findPinnedAtClientPos = (clientX: number, clientY: number): number | null => {
    const canvas = canvasRef.current;
    const rect = canvas?.getBoundingClientRect();
    if (!rect) return null;
    const clickPxX = clientX - rect.left;
    const clickPxY = clientY - rect.top;
    let closest: number | null = null;
    let minD = 18;
    for (const pxVal of pinnedXs) {
      const pyVal = evaluateY(analysis.a, analysis.b, analysis.c, pxVal);
      const sx = rect.width / 2 + (pxVal - view.cx) * view.scale;
      const sy = rect.height / 2 - (pyVal - view.cy) * view.scale;
      const d = Math.hypot(clickPxX - sx, clickPxY - sy);
      if (d <= minD) {
        minD = d;
        closest = pxVal;
      }
    }
    return closest;
  };

  const addFixedPointAtClientPos = (clientX: number, clientY: number) => {
    const wx = resolvePointOnParabola(clientX, clientY);
    setInspectX(wx);
    setHoverX(wx);
    onPinnedXsChange((prev) =>
      prev.some((p) => Math.abs(p - wx) < 0.03) ? prev : [...prev, wx].sort((a, b) => a - b),
    );
    const minB = analysis.x1 !== null ? analysis.x1 : 0;
    onSelectExplorerX(Math.max(minB, Math.min(analysis.xEnd, wx)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      mode: 'pan',
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origCx: view.cx,
      origCy: view.cy,
      pinchDist: null,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!dragRef.current.active) {
      const hx = resolvePointOnParabola(e.clientX, e.clientY);
      setHoverX(hx);
      setInspectX(hx);
      if (canvas) {
        canvas.style.cursor = findPinnedAtClientPos(e.clientX, e.clientY) !== null ? 'pointer' : 'crosshair';
      }
      return;
    }
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 4) {
      dragRef.current.moved = true;
    }
    setView((prev) => ({
      ...prev,
      cx: dragRef.current.origCx - dx / prev.scale,
      cy: dragRef.current.origCy + dy / prev.scale,
    }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const wasClick = !dragRef.current.moved;
    dragRef.current.active = false;
    if (wasClick) {
      // 1. Clicking directly on an existing fixed point removes it immediately
      const hitPinned = findPinnedAtClientPos(e.clientX, e.clientY);
      if (hitPinned !== null) {
        lastDeletedAtRef.current = performance.now();
        onPinnedXsChange((prev) => prev.filter((item) => Math.abs(item - hitPinned) >= 1e-4));
        return;
      }

      // 2. Support double-tap on touchscreens to place a fixed point
      const wx = resolvePointOnParabola(e.clientX, e.clientY);
      setHoverX(wx);
      setInspectX(wx);
      const minB = analysis.x1 !== null ? analysis.x1 : 0;
      onSelectExplorerX(Math.max(minB, Math.min(analysis.xEnd, wx)));

      if (e.pointerType === 'touch') {
        const now = performance.now();
        const prevTap = lastTouchTapRef.current;
        if (
          now - prevTap.time < 340 &&
          Math.hypot(e.clientX - prevTap.x, e.clientY - prevTap.y) < 34
        ) {
          lastTouchTapRef.current = { time: 0, x: 0, y: 0 };
          addFixedPointAtClientPos(e.clientX, e.clientY);
        } else {
          lastTouchTapRef.current = { time: now, x: e.clientX, y: e.clientY };
        }
      }
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (performance.now() - lastDeletedAtRef.current < 380) return;
    addFixedPointAtClientPos(e.clientX, e.clientY);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      dragRef.current.pinchDist = Math.hypot(dx, dy);
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2 && dragRef.current.pinchDist) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const nextDist = Math.hypot(dx, dy);
      const ratio = nextDist / dragRef.current.pinchDist;
      dragRef.current.pinchDist = nextDist;
      setView((prev) => ({
        ...prev,
        scale: Math.max(4, Math.min(260, prev.scale * ratio)),
      }));
    }
  };

  if (!open) return null;

  const activeDisplayX = hoverX ?? inspectX;
  const inspectY = evaluateY(analysis.a, analysis.b, analysis.c, activeDisplayX);
  const inspectSlope = evaluateSlope(analysis.a, analysis.b, activeDisplayX);

  return (
    <div
      ref={modalWrapperRef}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 ${
        isFullscreen ? 'p-0' : 'p-3 sm:p-6'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Gráfica 2D interactiva de la función cuadrática"
    >
      <div
        className={`flex flex-col border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden transition-all ${
          isFullscreen
            ? 'w-full h-full max-w-none rounded-none border-0'
            : 'w-full max-w-6xl h-[min(89vh,700px)] rounded-2xl'
        }`}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Gráfica 2D interactiva · {scenario.name}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm sm:text-base mt-0.5">
              {showEquation ? (
                <>
                  <span className="text-sky-700 dark:text-sky-300 font-semibold">
                    <MathFormula latex={toLatexGeneral(analysis.a, analysis.b, analysis.c)} />
                  </span>
                  <span className="text-amber-700 dark:text-amber-300 font-semibold">
                    <MathFormula latex={toLatexCanonical(analysis.a, analysis.h, analysis.k)} />
                  </span>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border border-dashed border-amber-400 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/50 text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-200">
                  <EyeOff className="w-4 h-4 shrink-0" />
                  <span>y = ? · Ecuación oculta (dedúcela desde la gráfica y tabla)</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {pinnedXs.length > 0 && (
              <button
                type="button"
                onClick={() => onPinnedXsChange([])}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-xs font-semibold transition-colors"
                title="Borrar los puntos colocados sobre la parábola"
              >
                <Trash2 className="w-4 h-4" />
                <span>Limpiar ({pinnedXs.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setView((v) => ({ ...v, scale: Math.min(260, v.scale * 1.25) }))}
              className="inline-flex items-center justify-center min-w-[42px] min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Acercar (mantiene tu encuadre)"
              aria-label="Acercar"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setView((v) => ({ ...v, scale: Math.max(4, v.scale * 0.8) }))}
              className="inline-flex items-center justify-center min-w-[42px] min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Alejar (mantiene tu encuadre)"
              aria-label="Alejar"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={fitToParabola}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition-colors"
              title="Ajustar vista a toda la parábola"
            >
              <Maximize2 className="w-4 h-4" />
              <span className="hidden sm:inline">Encuadrar</span>
            </button>
            <button
              type="button"
              onClick={toggleGraphFullscreen}
              className={`inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                isFullscreen
                  ? 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700'
                  : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100'
              }`}
              title="Proyectar gráfica en pantalla completa (F)"
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
              <span className="hidden sm:inline">
                {isFullscreen ? 'Ventana' : 'Pantalla completa'}
              </span>
            </button>
            {onOpenGeoGebra && (
              <button
                type="button"
                onClick={onOpenGeoGebra}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-xs font-semibold transition-colors"
                title="Abrir esta parábola en GeoGebra"
              >
                <Compass className="w-4 h-4" />
                <span className="hidden sm:inline">GeoGebra</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="ml-1 inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              <X className="w-4 h-4" />
              <span>Cerrar</span>
            </button>
          </div>
        </div>

        {/* Main workspace: Interactive 2D Canvas (left) + Sorted Point Table (right) */}
        <div className="relative flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Canvas area */}
          <div ref={canvasContainerRef} className="relative flex-1 min-h-[260px] min-w-0 overflow-hidden">
            <canvas
              ref={canvasRef}
              onWheel={handleWheel}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onDoubleClick={handleDoubleClick}
              onPointerLeave={() => setHoverX(null)}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              className="w-full h-full block cursor-crosshair touch-none"
            />

            {/* Solid instruction hint */}
            <div className="pointer-events-none absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-slate-100 shadow-sm">
              <MousePointerClick className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
              <span>Mueve el puntero para explorar · Doble clic para fijar · Clic en punto fijo para quitarlo</span>
            </div>
          </div>

          {/* Right-hand Ordered Points Table (High-contrast projector ready) */}
          <aside className="w-full md:w-[320px] lg:w-[350px] shrink-0 border-t-2 md:border-t-0 md:border-l-2 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 flex flex-col max-h-[36vh] md:max-h-none">
            <div className="flex items-center justify-between px-4 py-3 border-b-2 border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900">
              <div>
                <h3 className="text-sm font-extrabold text-slate-950 dark:text-white">
                  Tabla de puntos ({pinnedXs.length})
                </h3>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Ordenados de menor a mayor en x
                </p>
              </div>
              {pinnedXs.length > 0 && (
                <button
                  type="button"
                  onClick={() => onPinnedXsChange([])}
                  className="px-2.5 py-1 rounded-lg border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950 text-xs font-extrabold text-rose-700 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900 transition-colors"
                >
                  Vaciar
                </button>
              )}
            </div>

            {pinnedXs.length === 0 ? (
              <div className="flex-1 flex items-center justify-center p-5 text-center">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 leading-relaxed">
                  Haz <strong className="text-slate-950 dark:text-white">doble clic</strong> sobre la parábola para fijar puntos; aquí se ordenarán automáticamente de menor a mayor en{' '}
                  <span className="font-math font-extrabold text-slate-950 dark:text-white">x</span>.
                </p>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto">
                <table className="w-full text-sm border-collapse">
                  <thead className="sticky top-0 z-10 bg-slate-900 dark:bg-slate-800 text-white border-b-2 border-slate-700 text-xs font-extrabold uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 pl-3.5 pr-2 text-left">Pt</th>
                      <th className="py-2.5 px-2.5 text-right font-math">x</th>
                      <th className="py-2.5 px-2.5 text-right font-math">y = f(x)</th>
                      <th className="py-2.5 pl-1 pr-3 text-right w-9" aria-label="Quitar" />
                    </tr>
                  </thead>
                  <tbody>
                    {pinnedXs.map((pxVal, idx) => {
                      const pyVal = evaluateY(analysis.a, analysis.b, analysis.c, pxVal);
                      const isActive = Math.abs(pxVal - inspectX) < 1e-4;
                      const zebraClass =
                        idx % 2 === 0
                          ? 'bg-white dark:bg-slate-950'
                          : 'bg-slate-100/90 dark:bg-slate-900';
                      return (
                        <tr
                          key={pxVal}
                          onClick={() => {
                            setInspectX(pxVal);
                            const minB = analysis.x1 !== null ? analysis.x1 : 0;
                            onSelectExplorerX(Math.max(minB, Math.min(analysis.xEnd, pxVal)));
                          }}
                          className={`cursor-pointer border-b border-slate-300 dark:border-slate-700 transition-colors ${
                            isActive
                              ? 'bg-sky-100 dark:bg-sky-900/80 border-l-4 border-l-sky-600 dark:border-l-sky-400'
                              : `${zebraClass} hover:bg-sky-50 dark:hover:bg-slate-800`
                          }`}
                        >
                          <td className="py-2.5 pl-3.5 pr-2 font-math text-sm sm:text-base font-extrabold text-indigo-700 dark:text-indigo-300">
                            P{idx + 1}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-math text-sm sm:text-base font-extrabold text-slate-950 dark:text-white">
                            {fmt2(pxVal)}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-math text-sm sm:text-base font-extrabold text-slate-950 dark:text-white">
                            {fmt2(pyVal)}
                          </td>
                          <td className="py-2.5 pl-1 pr-2.5 text-right">
                            <button
                              type="button"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                onPinnedXsChange((prev) => prev.filter((item) => item !== pxVal));
                              }}
                              className="inline-flex items-center justify-center w-6 h-6 rounded text-slate-600 dark:text-slate-300 hover:text-rose-700 hover:bg-rose-100 dark:hover:bg-rose-950 transition-colors"
                              title={`Quitar P${idx + 1}`}
                              aria-label={`Quitar punto P${idx + 1}`}
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </aside>
        </div>

        {/* Bottom coordinate & slope readout */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs sm:text-sm">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              <strong className="text-cyan-700 dark:text-cyan-300">Punto dinámico:</strong>{' '}
              <span className="font-math font-bold">
                ({fmt2(activeDisplayX)}, {fmt2(inspectY)})
              </span>
            </span>
            <span>
              <strong className="text-emerald-700 dark:text-emerald-300">Pendiente tangente:</strong>{' '}
              <MathFormula latex={`\\frac{dy}{dx} = ${fmt2(inspectSlope)}`} />
            </span>
          </div>
          <div className="font-math text-slate-600 dark:text-slate-300 font-semibold">
            Vértice: ({fmt2(analysis.h)}, {fmt2(analysis.k)}) · Alcance x₂: {fmt2(analysis.xEnd)}
          </div>
        </div>
      </div>
    </div>
  );
}
