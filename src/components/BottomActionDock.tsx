import {
  Box,
  Compass,
  Grid,
  LineChart,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  StepForward,
  Timer,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { CameraPreset } from '../types/quadratic';
import type { SimulationStatus } from './QuadraticViewport3D';

interface BottomActionDockProps {
  isAnalysisMode: boolean;
  onSelectViewMode: (mode: '3d' | '2d_plane') => void;
  cameraPreset: CameraPreset;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  onOpenGraph2D: () => void;
  onOpenGeoGebra: () => void;
  simStatus: SimulationStatus;
  secondBySecond: boolean;
  onToggleSecondBySecond: () => void;
  onStepOneSecond: () => void;
  onRunTrajectory: () => void;
  onResetTrajectory: () => void;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  autoHide?: boolean;
}

export function BottomActionDock({
  isAnalysisMode,
  onSelectViewMode,
  cameraPreset,
  onSelectCameraPreset,
  onOpenGraph2D,
  onOpenGeoGebra,
  simStatus,
  secondBySecond,
  onToggleSecondBySecond,
  onStepOneSecond,
  onRunTrajectory,
  onResetTrajectory,
  drawerOpen,
  onToggleDrawer,
  autoHide = false,
}: BottomActionDockProps) {
  const [revealed, setRevealed] = useState(false);
  const hoveringDockRef = useRef(false);
  const hideTimerRef = useRef<number | null>(null);

  const clearHideTimer = () => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  const scheduleHide = () => {
    clearHideTimer();
    hideTimerRef.current = window.setTimeout(() => {
      if (!hoveringDockRef.current) {
        setRevealed(false);
      }
    }, 340);
  };

  useEffect(() => {
    if (!autoHide) {
      clearHideTimer();
      setRevealed((prev) => (prev ? false : prev));
      hoveringDockRef.current = false;
      return;
    }

    const onPointerMove = (e: PointerEvent) => {
      const distFromBottom = window.innerHeight - e.clientY;
      if (distFromBottom <= 44) {
        clearHideTimer();
        setRevealed(true);
      } else if (!hoveringDockRef.current && distFromBottom > 115) {
        scheduleHide();
      }
    };

    const onWindowLeave = () => {
      if (!hoveringDockRef.current) {
        scheduleHide();
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onWindowLeave);
    return () => {
      clearHideTimer();
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onWindowLeave);
    };
  }, [autoHide]);

  const isVisible = !autoHide || revealed || drawerOpen;
  const cameraButtons: Array<{ preset: CameraPreset; label: string; title: string }> = [
    { preset: 1, label: '1', title: 'Vista 1: Lateral ortogonal de laboratorio' },
    { preset: 2, label: '2', title: 'Vista 2: Seguimiento dinámico del proyectil' },
    { preset: 3, label: '3', title: 'Vista 3: Ángulo de estadio / meta' },
    { preset: 4, label: '4', title: 'Vista 4: Maqueta 3D libre' },
  ];

  const runBtnClass =
    simStatus === 'running'
      ? 'bg-amber-600 hover:bg-amber-700 active:bg-amber-800'
      : simStatus === 'paused'
        ? 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800'
        : 'bg-sky-600 hover:bg-sky-700 active:bg-sky-800';

  const runBtnLabel =
    simStatus === 'running'
      ? 'Pausar'
      : simStatus === 'paused'
        ? 'Seguir'
        : 'Ejecutar';

  return (
    <>
      {/* Subtle Windows-style bottom edge hot-zone to reveal dock in projection mode */}
      {autoHide && !isVisible && (
        <div
          onPointerEnter={() => {
            clearHideTimer();
            setRevealed(true);
          }}
          onClick={() => {
            clearHideTimer();
            setRevealed(true);
          }}
          className="fixed bottom-0 inset-x-0 h-6 z-20 flex items-end justify-center pb-1.5 cursor-pointer"
          title="Pasa el cursor por aquí para mostrar los controles"
          aria-hidden="true"
        >
          <span className="w-16 h-1 rounded-full bg-slate-500/50 dark:bg-slate-400/50 backdrop-blur-sm shadow-sm transition-opacity" />
        </div>
      )}

      <nav
        aria-label="Barra de acciones de simulación y vista"
        className={`pointer-events-none fixed bottom-2.5 inset-x-2 z-30 flex justify-center transition-all duration-200 ease-out ${
          drawerOpen ? 'lg:pr-[340px]' : ''
        } ${
          isVisible
            ? 'translate-y-0 opacity-100'
            : 'translate-y-[calc(100%+20px)] opacity-0'
        }`}
      >
        <div
          onPointerEnter={() => {
            hoveringDockRef.current = true;
            clearHideTimer();
            if (autoHide) setRevealed(true);
          }}
          onPointerLeave={() => {
            hoveringDockRef.current = false;
            if (autoHide && !drawerOpen) {
              scheduleHide();
            }
          }}
          className={`flex flex-wrap items-center justify-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm text-slate-900 dark:text-slate-100 shadow-lg px-1.5 py-1 ${
            isVisible ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
        {/* Primary Simulation Controls (Ejecutar / Pausar / Seguir + 1s/pt + Reset) */}
        <button
          type="button"
          onClick={onRunTrajectory}
          className={`inline-flex items-center justify-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-lg text-white text-xs font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0 ${runBtnClass}`}
          title="Ejecutar, pausar o reanudar trayectoria sobre y = ax² + bx + c (Espacio)"
        >
          {simStatus === 'running' ? (
            <Pause className="w-3.5 h-3.5 fill-current shrink-0" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current shrink-0" />
          )}
          <span>{runBtnLabel}</span>
        </button>

        <button
          type="button"
          onClick={onStepOneSecond}
          className="inline-flex items-center justify-center gap-1 min-h-[34px] px-2 py-1 rounded-lg border border-indigo-500/80 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-xs font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
          title="Avanza 1 segundo y pausa automáticamente en el siguiente punto entero (x, y) (S)"
        >
          <StepForward className="w-3.5 h-3.5 shrink-0" />
          <span>Paso 1s</span>
        </button>

        <button
          type="button"
          onClick={onToggleSecondBySecond}
          aria-pressed={secondBySecond}
          className={`inline-flex items-center justify-center gap-1 min-h-[34px] px-2 py-1 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            secondBySecond
              ? 'bg-cyan-600 border-cyan-500 text-white shadow-sm hover:bg-cyan-700'
              : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
          }`}
          title="Modo segundo a segundo: recorre la parábola 1 unidad por segundo mostrando cada punto (x, y)"
        >
          <Timer className="w-3.5 h-3.5 shrink-0" />
          <span>1s/pt</span>
        </button>

        <button
          type="button"
          onClick={onResetTrajectory}
          className="inline-flex items-center justify-center min-w-[34px] min-h-[34px] p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0"
          title="Reiniciar al punto de salida (R)"
          aria-label="Reiniciar trayectoria"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
        </button>

        {/* Segmented View Mode Switcher: 3D | Plano 2D | Gráfica */}
        <div
          className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
          role="group"
          aria-label="Modo de visualización"
        >
          <button
            type="button"
            onClick={() => onSelectViewMode('3d')}
            aria-pressed={!isAnalysisMode}
            className={`inline-flex items-center justify-center gap-1 min-h-[30px] px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
              !isAnalysisMode
                ? 'bg-slate-900 dark:bg-sky-600 text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
            }`}
            title="Vista 3D arquitectónica interactiva"
          >
            <Box className="w-3.5 h-3.5 shrink-0" />
            <span>3D</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectViewMode('2d_plane')}
            aria-pressed={isAnalysisMode}
            className={`inline-flex items-center justify-center gap-1 min-h-[30px] px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
              isAnalysisMode
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
            }`}
            title="Plano cartesiano ortogonal 2D sobre el escenario (A)"
          >
            <Grid className="w-3.5 h-3.5 shrink-0" />
            <span>Plano 2D</span>
          </button>

          <button
            type="button"
            onClick={onOpenGraph2D}
            className="inline-flex items-center justify-center gap-1 min-h-[30px] px-2 py-1 rounded-md text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            title="Abrir gráfica cartesiana interactiva 2D con puntos y tabla (G)"
          >
            <LineChart className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>Gráfica</span>
          </button>

          <button
            type="button"
            onClick={onOpenGeoGebra}
            className="inline-flex items-center justify-center gap-1 min-h-[30px] px-2 py-1 rounded-md text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            title="Abrir parábola en GeoGebra integrado o descargar archivo .ggb"
          >
            <Compass className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>GeoGebra</span>
          </button>
        </div>

        {/* Compact Camera Presets 1-4 (only in 3D view) */}
        {!isAnalysisMode && (
          <div
            className="hidden sm:flex items-center gap-0.5 pl-1 border-l border-slate-200 dark:border-slate-700"
            role="group"
            aria-label="Ángulos de cámara 1 a 4"
          >
            {cameraButtons.map(({ preset, label, title }) => {
              const active = cameraPreset === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onSelectCameraPreset(preset)}
                  title={title}
                  className={`min-w-[28px] min-h-[30px] rounded-md font-math text-[11px] font-bold transition-colors shrink-0 ${
                    active
                      ? 'bg-slate-900 dark:bg-sky-500 text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {/* Collapsible Right Drawer Trigger */}
        <div className="pl-1 border-l border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={onToggleDrawer}
            aria-expanded={drawerOpen}
            className={`inline-flex items-center justify-center gap-1 min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              drawerOpen
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600'
            }`}
            title="Mostrar u ocultar panel de parámetros, elementos y tabulación (P)"
          >
            {drawerOpen ? (
              <PanelRightClose className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{drawerOpen ? 'Cerrar' : 'Panel'}</span>
          </button>
        </div>
      </div>
    </nav>
    </>
  );
}
