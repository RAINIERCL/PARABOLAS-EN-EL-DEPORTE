import {
  Download,
  ExternalLink,
  EyeOff,
  Maximize,
  Minimize,
  RefreshCw,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { QuadraticAnalysis, ScenarioPreset } from '../types/quadratic';
import {
  buildGeoGebraCommands,
  buildGeoGebraWebUrl,
  downloadBase64GgbFile,
  downloadFallbackGgbFile,
  getGeoGebraBounds,
} from '../utils/geogebraExport';
import { MathFormula, toLatexCanonical, toLatexGeneral } from './MathFormula';

interface GeoGebraAppletApi {
  evalCommand: (cmd: string) => boolean;
  setCoordSystem: (xmin: number, xmax: number, ymin: number, ymax: number) => void;
  newConstruction: () => void;
  setSize: (width: number, height: number) => void;
  getBase64: (callback: (b64: string) => void) => void;
  setColor?: (objName: string, red: number, green: number, blue: number) => void;
  setVisible?: (objName: string, visible: boolean) => void;
  exists?: (objName: string) => boolean;
}

interface GGBAppletConstructor {
  new (
    parameters: Record<string, unknown>,
    html5NoWebSimple?: boolean | string,
  ): {
    inject: (elementId: string) => void;
  };
}

declare global {
  interface Window {
    GGBApplet?: GGBAppletConstructor;
  }
}

let deployScriptPromise: Promise<void> | null = null;

function loadDeployGeoGebra(): Promise<void> {
  if (typeof window !== 'undefined' && window.GGBApplet) {
    return Promise.resolve();
  }
  if (deployScriptPromise) return deployScriptPromise;

  deployScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-geogebra-deploy="true"]',
    );
    if (existing) {
      if (window.GGBApplet) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          deployScriptPromise = null;
          reject(new Error('No se pudo cargar deployggb.js'));
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://www.geogebra.org/apps/deployggb.js';
    script.async = true;
    script.dataset.geogebraDeploy = 'true';
    script.onload = () => {
      if (window.GGBApplet) {
        resolve();
      } else {
        deployScriptPromise = null;
        reject(new Error('GeoGebra no inicializó correctamente'));
      }
    };
    script.onerror = () => {
      deployScriptPromise = null;
      reject(new Error('Sin conexión con GeoGebra'));
    };
    document.head.appendChild(script);
  });

  return deployScriptPromise;
}

interface GeoGebraModalProps {
  open: boolean;
  onClose: () => void;
  scenario: ScenarioPreset;
  analysis: QuadraticAnalysis;
  explorerX: number;
  pinnedXs: number[];
  showEquation?: boolean;
}

export function GeoGebraModal({
  open,
  onClose,
  scenario,
  analysis,
  explorerX,
  pinnedXs,
  showEquation = true,
}: GeoGebraModalProps) {
  const modalWrapperRef = useRef<HTMLDivElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<GeoGebraAppletApi | null>(null);
  const containerId = useId().replace(/:/g, '_');
  const appletElementId = `ggb_host_${containerId}`;

  const [ggbAppType, setGgbAppType] = useState<'graphing' | 'classic'>('graphing');
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const enteredNativeFsRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const lastSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });

  const latestRef = useRef({ scenario, analysis, explorerX, pinnedXs });
  latestRef.current = { scenario, analysis, explorerX, pinnedXs };

  const syncParabolaIntoApplet = useCallback((api: GeoGebraAppletApi) => {
    const { scenario: sc, analysis: an, explorerX: ex, pinnedXs: pxList } = latestRef.current;
    try {
      api.newConstruction();
      const cmds = buildGeoGebraCommands(an, ex, pxList);
      for (const cmd of cmds) {
        api.evalCommand(cmd);
      }

      // Reinforce crisp 0..255 colors & visibility via JS API so Algebra circles never appear blank
      const palette: Array<[string, number, number, number]> = [
        ['f', 2, 132, 199],
        ['V', 217, 119, 6],
        ['eje', 147, 51, 234],
        ['R_1', 16, 185, 129],
        ['R_2', 5, 150, 105],
        ['C', 225, 29, 72],
        ['P', 6, 182, 212],
      ];
      pxList.forEach((_, idx) => {
        palette.push([`P_${idx + 1}`, 79, 70, 229]);
      });
      for (const [name, r, g, b] of palette) {
        if (!api.exists || api.exists(name)) {
          api.setColor?.(name, r, g, b);
          api.setVisible?.(name, true);
        }
      }

      const b = getGeoGebraBounds(an, sc, pxList);
      api.setCoordSystem(b.xmin, b.xmax, b.ymin, b.ymax);
    } catch {
      // Ignore transient applet sync errors
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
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
    if (!open) {
      setIsFullscreen((prev) => (prev ? false : prev));
      if (enteredNativeFsRef.current && document.fullscreenElement === modalWrapperRef.current) {
        document.exitFullscreen?.().catch(() => {});
      }
      enteredNativeFsRef.current = false;
      apiRef.current = null;
      return;
    }

    const onFsChange = () => {
      if (enteredNativeFsRef.current && !document.fullscreenElement) {
        enteredNativeFsRef.current = false;
        setIsFullscreen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      } else if (e.key === 'f' || e.key === 'F') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          toggleFullscreen();
        }
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, toggleFullscreen]);

  // Mount and inject GeoGebra applet whenever modal opens or mode switches
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    apiRef.current = null;
    lastSizeRef.current = { w: 0, h: 0 };
    setStatus('loading');

    const host = hostRef.current;
    if (host) {
      host.innerHTML = '';
    }

    loadDeployGeoGebra()
      .then(() => {
        if (cancelled || !hostRef.current || !window.GGBApplet) return;
        const rect = hostRef.current.getBoundingClientRect();
        const width = Math.max(320, Math.round(rect.width || 900));
        const height = Math.max(320, Math.round(rect.height || 520));
        lastSizeRef.current = { w: width, h: height };

        const params: Record<string, unknown> = {
          appName: ggbAppType,
          width,
          height,
          language: 'es',
          showToolBar: true,
          showAlgebraInput: true,
          showMenuBar: ggbAppType === 'classic',
          allowStyleBar: true,
          enableRightClick: true,
          enableShiftDragZoom: true,
          showResetIcon: true,
          useBrowserForJS: true,
          appletOnLoad: (api: GeoGebraAppletApi) => {
            if (cancelled) return;
            apiRef.current = api;
            setStatus('ready');
          },
        };

        const applet = new window.GGBApplet(params, true);
        applet.inject(appletElementId);
      })
      .catch(() => {
        if (!cancelled) {
          setStatus('error');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, ggbAppType, appletElementId]);

  // Keep GeoGebra sized to its container (including fullscreen changes)
  useEffect(() => {
    if (!open) return;
    const host = hostRef.current;
    if (!host) return;
    let rafId = 0;
    const ro = new ResizeObserver((entries) => {
      const api = apiRef.current;
      if (!api || entries.length === 0) return;
      const { width, height } = entries[0].contentRect;
      const w = Math.round(width);
      const h = Math.round(height);
      if (
        w > 120 &&
        h > 120 &&
        (Math.abs(w - lastSizeRef.current.w) > 2 || Math.abs(h - lastSizeRef.current.h) > 2)
      ) {
        lastSizeRef.current = { w, h };
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          try {
            api.setSize(w, h);
          } catch {
            // Ignore resize glitches during transition
          }
        });
      }
    });
    ro.observe(host);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [open]);

  // Re-sync parabola automatically if equation parameters or pinned points change while open
  useEffect(() => {
    if (!open || status !== 'ready' || !apiRef.current) return;
    syncParabolaIntoApplet(apiRef.current);
  }, [open, status, scenario.id, analysis, pinnedXs, syncParabolaIntoApplet]);

  const handleDownloadGgb = () => {
    const api = apiRef.current;
    if (api && typeof api.getBase64 === 'function') {
      try {
        api.getBase64((b64) => {
          if (b64 && b64.length > 20) {
            downloadBase64GgbFile(b64, `parabola_${scenario.id}`);
          } else {
            downloadFallbackGgbFile(scenario, analysis, explorerX, pinnedXs);
          }
        });
        return;
      } catch {
        // Fallback below
      }
    }
    downloadFallbackGgbFile(scenario, analysis, explorerX, pinnedXs);
  };

  if (!open) return null;

  const externalGgbUrl = buildGeoGebraWebUrl(analysis, explorerX, pinnedXs);

  return (
    <div
      ref={modalWrapperRef}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 ${
        isFullscreen ? 'p-0' : 'p-2 sm:p-5'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="GeoGebra integrado con la parábola activa"
    >
      <div
        className={`flex flex-col border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden transition-all ${
          isFullscreen
            ? 'w-full h-full max-w-none rounded-none border-0'
            : 'w-full max-w-[1220px] h-[min(92vh,780px)] rounded-2xl'
        }`}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              <span className="inline-block w-2 h-2 rounded-full bg-indigo-500" />
              <span>GeoGebra Interactivo · {scenario.name}</span>
              {pinnedXs.length > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-200 border border-indigo-300 dark:border-indigo-700 font-bold">
                  {pinnedXs.length} {pinnedXs.length === 1 ? 'punto fijado importado' : 'puntos fijados importados'}
                </span>
              )}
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
                  <span>y = ? · Ecuación oculta (modo asociación)</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Switch between Graphing Calculator and GeoGebra Classic */}
            <div className="inline-flex p-0.5 rounded-xl bg-slate-200/80 dark:bg-slate-800 border border-slate-300 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setGgbAppType('graphing')}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  ggbAppType === 'graphing'
                    ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                Graficadora
              </button>
              <button
                type="button"
                onClick={() => setGgbAppType('classic')}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  ggbAppType === 'classic'
                    ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                Clásico
              </button>
            </div>

            {status === 'ready' && (
              <button
                type="button"
                onClick={() => apiRef.current && syncParabolaIntoApplet(apiRef.current)}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold transition-colors"
                title="Reencuadrar y restablecer la parábola en GeoGebra"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reencuadrar</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadGgb}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border border-emerald-600/80 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-colors"
              title="Descargar archivo .ggb para abrirlo en GeoGebra instalado en tu computadora"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Descargar .ggb</span>
            </button>

            <a
              href={externalGgbUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border border-indigo-500/80 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition-colors"
              title="Abrir esta misma parábola en una pestaña de geogebra.org"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">GeoGebra Web</span>
            </a>

            <button
              type="button"
              onClick={toggleFullscreen}
              className={`inline-flex items-center gap-1.5 min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                isFullscreen
                  ? 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100'
              }`}
              title="Pantalla completa (F)"
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              <X className="w-4 h-4" />
              <span>Cerrar</span>
            </button>
          </div>
        </div>

        {/* GeoGebra Container */}
        <div className="relative flex-1 min-h-[320px] bg-white overflow-hidden">
          <div id={appletElementId} ref={hostRef} className="w-full h-full" />

          {status === 'loading' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-slate-100 p-6 text-center">
              <div className="w-9 h-9 rounded-full border-4 border-indigo-200 border-t-indigo-600 animate-spin" />
              <div className="text-sm font-bold">Cargando GeoGebra con la parábola activa...</div>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md">
                También puedes usar <strong>Descargar .ggb</strong> arriba si prefieres abrirla directamente en GeoGebra instalado en tu computadora.
              </p>
            </div>
          )}

          {status === 'error' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 p-6 text-center">
              <div className="max-w-md space-y-2">
                <h3 className="text-base font-extrabold">
                  No se pudo cargar GeoGebra embebido en este momento
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Puedes descargar el archivo <strong>.ggb</strong> listo con tu parábola, vértice, raíces y eje de simetría para abrirlo con doble clic en el GeoGebra de tu computadora, o abrir GeoGebra Web en una pestaña nueva.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleDownloadGgb}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar archivo .ggb</span>
                </button>
                <a
                  href={externalGgbUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-sm transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Abrir en geogebra.org</span>
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
