import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Highlighter,
  Moon,
  Presentation,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { stadiumAudio } from './audio/stadiumAudio';
import { BottomActionDock } from './components/BottomActionDock';
import { GeoGebraModal } from './components/GeoGebraModal';
import { Graph2DModal } from './components/Graph2DModal';
import { ManualModal } from './components/ManualModal';
import { MathFormula, toLatexCanonical, toLatexGeneral } from './components/MathFormula';
import { PlumonesOverlay } from './components/PlumonesOverlay';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { QuadraticViewport3D, type SimulationStatus } from './components/QuadraticViewport3D';
import { RightControlDrawer } from './components/RightControlDrawer';
import { SCENARIO_MAP, SCENARIOS } from './data/scenarios';
import {
  analyzeQuadratic,
  canonicalToGeneral,
  evaluateY,
  fmt2,
  formatGeneralEquation,
  generalToCanonical,
  type GoalOutcome,
} from './math/quadraticMath';
import type {
  AlgebraicMode,
  AnalysisToggles,
  CameraPreset,
  CanonicalParams,
  QuadraticParams,
  ScenarioId,
} from './types/quadratic';

function getDefaultExplorerX(h: number, xEnd: number): number {
  const maxInt = Math.max(1, Math.floor(xEnd) - 1);
  const candidate = Math.round(h) >= 2 ? Math.round(h) - 1 : Math.round(h) + 1;
  return Math.max(1, Math.min(maxInt, candidate));
}

export default function App() {
  const [scenarioId, setScenarioId] = useState<ScenarioId>('soccer_freekick');
  const scenario = SCENARIO_MAP.get(scenarioId) ?? SCENARIOS[0];

  const [params, setParams] = useState<QuadraticParams>(scenario.initialParams);
  const [algebraicMode, setAlgebraicMode] = useState<AlgebraicMode>('general');
  const [showEquation, setShowEquation] = useState(true);
  const [isAnalysisMode, setIsAnalysisMode] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>(4);
  const [cameraResetTick, setCameraResetTick] = useState(0);
  const [isBoardMode, setIsBoardMode] = useState(false);
  const [plumonesOpen, setPlumonesOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [scenarioMenuOpen, setScenarioMenuOpen] = useState(false);
  const [graphOpen, setGraphOpen] = useState(false);
  const [geogebraOpen, setGeogebraOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [iosModalOpen, setIosModalOpen] = useState(false);
  const [pinnedXs, setPinnedXs] = useState<number[]>([]);
  const [goalToast, setGoalToast] = useState<GoalOutcome | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [toggles, setToggles] = useState<AnalysisToggles>({
    vertex: true,
    symmetryAxis: false,
    roots: true,
    yIntercept: false,
    explorer: true,
    tangentVectors: false,
  });

  const [runCounter, setRunCounter] = useState(0);
  const [stepCounter, setStepCounter] = useState(0);
  const [clearStepCounter, setClearStepCounter] = useState(0);
  const [resetCounter, setResetCounter] = useState(0);
  const [simPaused, setSimPaused] = useState(false);
  const [secondBySecond, setSecondBySecond] = useState(false);

  const analysis = useMemo(() => analyzeQuadratic(params), [params]);
  const canonical: CanonicalParams = useMemo(
    () => generalToCanonical(params.a, params.b, params.c),
    [params],
  );

  const [explorerX, setExplorerX] = useState<number>(() =>
    getDefaultExplorerX(analysis.h, analysis.xEnd),
  );
  const [simReadout, setSimReadout] = useState<{
    status: SimulationStatus;
    x: number;
    y: number;
  }>({ status: 'idle', x: analysis.xStart, y: analysis.c });

  const isViewportPaused =
    scenarioMenuOpen || graphOpen || geogebraOpen || manualOpen || iosModalOpen;

  // Sync HTML .dark class for Tailwind v4 @custom-variant dark
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [isDark]);

  // Sync Web Audio ambient state
  useEffect(() => {
    stadiumAudio.setScenario(scenarioId);
  }, [scenarioId]);

  useEffect(() => {
    stadiumAudio.setEnabled(audioEnabled);
  }, [audioEnabled]);

  useEffect(() => {
    if (!audioEnabled) return;
    const unlockAudio = () => {
      stadiumAudio.unlock();
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, [audioEnabled]);

  useEffect(() => {
    stadiumAudio.setPaused(isViewportPaused);
  }, [isViewportPaused]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      stadiumAudio.dispose();
    };
  }, []);

  const handleEnterProjectionMode = useCallback(() => {
    setScenarioMenuOpen(false);
    setGraphOpen(false);
    setGeogebraOpen(false);
    setManualOpen(false);
    setDrawerOpen(false);
    setIsBoardMode(true);
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  }, []);

  const handleExitProjectionMode = useCallback(() => {
    setPlumonesOpen(false);
    setIsBoardMode(false);
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && !graphOpen && !geogebraOpen && !manualOpen) {
        setPlumonesOpen(false);
        setIsBoardMode(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, [graphOpen, geogebraOpen, manualOpen]);

  // Classroom keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (manualOpen) {
          setManualOpen(false);
          return;
        }
        if (geogebraOpen) {
          setGeogebraOpen(false);
          return;
        }
        if (graphOpen) {
          setGraphOpen(false);
          return;
        }
        if (scenarioMenuOpen) {
          setScenarioMenuOpen(false);
          return;
        }
        if (isBoardMode) {
          handleExitProjectionMode();
          return;
        }
      }

      const target = e.target as HTMLElement | null;
      const isInput = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
      if (isInput) return;

      if (e.code === 'Space') {
        e.preventDefault();
        stadiumAudio.unlock();
        if (simReadout.status === 'running') {
          setSimPaused(true);
        } else if (simReadout.status === 'paused') {
          setSimPaused(false);
        } else {
          setGoalToast(null);
          setSimPaused(false);
          setRunCounter((c) => c + 1);
        }
      } else if (e.key === 'a' || e.key === 'A') {
        setIsAnalysisMode((prev) => !prev);
      } else if (e.key === 'g' || e.key === 'G') {
        setGraphOpen((prev) => !prev);
      } else if ((e.key === 'f' || e.key === 'F') && !graphOpen && !geogebraOpen && !manualOpen) {
        e.preventDefault();
        if (isBoardMode) {
          handleExitProjectionMode();
        } else {
          handleEnterProjectionMode();
        }
      } else if (e.key === 's' || e.key === 'S') {
        stadiumAudio.unlock();
        setSecondBySecond(true);
        setGoalToast(null);
        setSimPaused(false);
        setStepCounter((c) => c + 1);
      } else if (e.key === 'r' || e.key === 'R') {
        setSimPaused(false);
        setSimReadout((prev) => ({ ...prev, status: 'idle' }));
        setGoalToast(null);
        setResetCounter((c) => c + 1);
      } else if (e.key === 'p' || e.key === 'P') {
        setDrawerOpen((prev) => !prev);
      } else if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        const preset = Number(e.key) as CameraPreset;
        setIsAnalysisMode(false);
        setCameraPreset(preset);
        setCameraResetTick((t) => t + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isBoardMode,
    graphOpen,
    geogebraOpen,
    manualOpen,
    scenarioMenuOpen,
    simReadout.status,
    handleEnterProjectionMode,
    handleExitProjectionMode,
  ]);

  // Keep explorerX clamped inside valid root span when equation changes
  useEffect(() => {
    const minB = analysis.x1 !== null ? analysis.x1 : 0;
    const maxB = analysis.xEnd;
    setExplorerX((prev) => {
      if (Number.isNaN(prev)) return analysis.h;
      const clamped = Math.max(minB, Math.min(maxB, prev));
      return Math.abs(clamped - prev) < 1e-9 ? prev : clamped;
    });
  }, [analysis.x1, analysis.xEnd, analysis.h]);

  const handleSelectScenario = useCallback((id: ScenarioId) => {
    const next = SCENARIO_MAP.get(id);
    if (!next) return;
    setScenarioId(id);
    setParams({ ...next.initialParams });
    setPinnedXs([]);
    const nextAna = analyzeQuadratic(next.initialParams);
    setExplorerX(getDefaultExplorerX(nextAna.h, nextAna.xEnd));
    setSimPaused(false);
    setSimReadout({ status: 'idle', x: nextAna.xStart, y: nextAna.c });
    setGoalToast(null);
    setScenarioMenuOpen(false);
  }, []);

  const handleStepScenario = useCallback(
    (dir: -1 | 1) => {
      const idx = SCENARIOS.findIndex((s) => s.id === scenarioId);
      const nextIdx = (idx + dir + SCENARIOS.length) % SCENARIOS.length;
      handleSelectScenario(SCENARIOS[nextIdx].id);
    },
    [scenarioId, handleSelectScenario],
  );

  const handleGeneralChange = useCallback((patch: Partial<QuadraticParams>) => {
    setParams((prev) => ({
      a: patch.a !== undefined ? Math.min(-1, Math.round(patch.a)) : prev.a,
      b: patch.b !== undefined ? Math.round(patch.b) : prev.b,
      c: patch.c !== undefined ? Math.round(patch.c) : prev.c,
    }));
  }, []);

  const handleCanonicalChange = useCallback(
    (patch: Partial<CanonicalParams>) => {
      const nextA = patch.a !== undefined ? Math.min(-1, Math.round(patch.a)) : canonical.a;
      const nextH = patch.h !== undefined ? Math.round(patch.h) : canonical.h;
      const nextK = patch.k !== undefined ? Math.round(patch.k) : canonical.k;
      setParams(canonicalToGeneral(nextA, nextH, nextK));
    },
    [canonical],
  );

  const handleResetParams = useCallback(() => {
    setParams({ ...scenario.initialParams });
    const nextAna = analyzeQuadratic(scenario.initialParams);
    setExplorerX(getDefaultExplorerX(nextAna.h, nextAna.xEnd));
    setGoalToast(null);
  }, [scenario]);

  const handleToggleElement = useCallback((key: keyof AnalysisToggles) => {
    setToggles((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleRunTrajectory = useCallback(() => {
    stadiumAudio.unlock();
    if (simReadout.status === 'running') {
      setSimPaused(true);
    } else if (simReadout.status === 'paused') {
      setClearStepCounter((c) => c + 1);
      setSimPaused(false);
    } else {
      setGoalToast(null);
      setSimPaused(false);
      setRunCounter((c) => c + 1);
    }
  }, [simReadout.status]);

  const handleStepOneSecond = useCallback(() => {
    stadiumAudio.unlock();
    setSecondBySecond(true);
    setGoalToast(null);
    setSimPaused(false);
    setStepCounter((c) => c + 1);
  }, []);

  const handleResetTrajectory = useCallback(() => {
    setSimPaused(false);
    setSimReadout((prev) => ({ ...prev, status: 'idle' }));
    setGoalToast(null);
    setResetCounter((c) => c + 1);
  }, []);

  const handleSelectViewMode = useCallback((mode: '3d' | '2d_plane') => {
    setIsAnalysisMode(mode === '2d_plane');
  }, []);

  const handleSelectCameraPreset = useCallback((preset: CameraPreset) => {
    setIsAnalysisMode(false);
    setCameraPreset(preset);
    setCameraResetTick((t) => t + 1);
  }, []);

  const handleSimulationStateChange = useCallback(
    (status: SimulationStatus, x: number, y: number) => {
      setSimReadout((prev) =>
        prev.status === status &&
        Math.abs(prev.x - x) < 1e-4 &&
        Math.abs(prev.y - y) < 1e-4
          ? prev
          : { status, x, y },
      );
    },
    [],
  );

  const handleAutoPauseStep = useCallback(() => {
    setSimPaused(true);
  }, []);

  const handleCloseGraph = useCallback(() => setGraphOpen(false), []);
  const handleCloseGeoGebra = useCallback(() => setGeogebraOpen(false), []);
  const handleCloseManual = useCallback(() => setManualOpen(false), []);
  const handleOpenGraph = useCallback(() => setGraphOpen(true), []);
  const handleOpenGeoGebra = useCallback(() => setGeogebraOpen(true), []);
  const handleToggleDrawer = useCallback(() => setDrawerOpen((o) => !o), []);
  const handleCloseDrawer = useCallback(() => setDrawerOpen(false), []);
  const handleToggleSecondBySecond = useCallback(() => setSecondBySecond((s) => !s), []);
  const handleToggleShowEquation = useCallback(() => setShowEquation((v) => !v), []);
  const handleClosePlumones = useCallback(() => setPlumonesOpen(false), []);

  const handleSelectExplorerFromGraph = useCallback(
    (x: number) => {
      setToggles((prev) => (prev.explorer ? prev : { ...prev, explorer: true }));
      setExplorerX(x);
    },
    [],
  );

  const handleOpenGeoGebraFromGraph = useCallback(() => {
    setGraphOpen(false);
    setGeogebraOpen(true);
  }, []);

  const handleGoalOutcome = useCallback((outcome: GoalOutcome) => {
    setGoalToast(outcome);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setGoalToast(null);
    }, 3400);
  }, []);

  const activeLatex =
    algebraicMode === 'general'
      ? toLatexGeneral(analysis.a, analysis.b, analysis.c)
      : toLatexCanonical(analysis.a, analysis.h, analysis.k);

  const liveCoord =
    simReadout.status === 'running' || simReadout.status === 'paused'
      ? { x: simReadout.x, y: simReadout.y, paused: simReadout.status === 'paused' }
      : toggles.explorer
        ? { x: explorerX, y: evaluateY(analysis.a, analysis.b, analysis.c, explorerX), paused: false }
        : null;

  const groupAScenarios = SCENARIOS.filter((s) => s.group === 'A');
  const groupBScenarios = SCENARIOS.filter((s) => s.group === 'B');

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-200 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Full-viewport 3D / 2D WebGL Canvas */}
      <QuadraticViewport3D
        scenario={scenario}
        analysis={analysis}
        toggles={toggles}
        isAnalysisMode={isAnalysisMode}
        cameraPreset={cameraPreset}
        cameraResetTick={cameraResetTick}
        onCameraPresetChange={setCameraPreset}
        isDark={isDark}
        paused={isViewportPaused}
        simPaused={simPaused}
        secondBySecond={secondBySecond}
        explorerX={explorerX}
        onExplorerXChange={setExplorerX}
        runCounter={runCounter}
        stepCounter={stepCounter}
        clearStepCounter={clearStepCounter}
        resetCounter={resetCounter}
        onSimulationStateChange={handleSimulationStateChange}
        onAutoPauseStep={handleAutoPauseStep}
        onGoalOutcome={handleGoalOutcome}
      />

      {/* REGION 1: Compact High-Contrast Solid Top Header */}
      {!isBoardMode && (
        <header className="fixed top-0 inset-x-0 z-30 min-h-[58px] px-3 py-1.5 flex items-center justify-between gap-2 bg-white dark:bg-slate-900 border-b border-slate-300 dark:border-slate-700 shadow-sm">
          {/* Left: Sport Selector (< Anterior | Deporte ▾ | Siguiente >) */}
          <div className="relative flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => handleStepScenario(-1)}
              className="inline-flex items-center justify-center min-w-[38px] min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              title="Deporte anterior"
              aria-label="Deporte anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setScenarioMenuOpen((v) => !v)}
              aria-expanded={scenarioMenuOpen}
              className="inline-flex items-center gap-2 min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <span className="font-math font-bold text-sky-700 dark:text-sky-300">
                {scenario.number}/10
              </span>
              <span className="max-w-[125px] sm:max-w-[200px] truncate text-slate-950 dark:text-white">
                {scenario.name}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-slate-500 transition-transform shrink-0 ${
                  scenarioMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => handleStepScenario(1)}
              className="inline-flex items-center justify-center min-w-[38px] min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              title="Siguiente deporte"
              aria-label="Siguiente deporte"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            {scenarioMenuOpen && (
              <div className="absolute top-full left-0 mt-2 w-[min(700px,95vw)] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 z-50">
                <div>
                  <div className="text-xs font-bold text-slate-600 dark:text-slate-400 pb-2 mb-2 border-b border-slate-200 dark:border-slate-800">
                    Grupo A · Salida desde el suelo (c = 0)
                  </div>
                  <div className="space-y-1">
                    {groupAScenarios.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleSelectScenario(s.id)}
                        className={`w-full text-left min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
                          s.id === scenarioId
                            ? 'bg-sky-600 text-white'
                            : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="truncate">
                          {s.number}. {s.name}
                        </span>
                        {showEquation && (
                          <span className="font-math text-[11px] opacity-90 shrink-0">
                            {formatGeneralEquation(s.initialParams.a, s.initialParams.b, s.initialParams.c)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-bold text-slate-600 dark:text-slate-400 pb-2 mb-2 border-b border-slate-200 dark:border-slate-800">
                    Grupo B · Altura inicial (c &gt; 0)
                  </div>
                  <div className="space-y-1">
                    {groupBScenarios.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleSelectScenario(s.id)}
                        className={`w-full text-left min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
                          s.id === scenarioId
                            ? 'bg-sky-600 text-white'
                            : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="truncate">
                          {s.number}. {s.name}
                        </span>
                        {showEquation && (
                          <span className="font-math text-[11px] opacity-90 shrink-0">
                            {formatGeneralEquation(s.initialParams.a, s.initialParams.b, s.initialParams.c)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Center: Prominent Active KaTeX Equation (click toggles General <-> Canónica) */}
          <button
            type="button"
            onClick={() => {
              if (showEquation) {
                setAlgebraicMode((m) => (m === 'general' ? 'canonical' : 'general'));
              } else {
                setShowEquation(true);
              }
            }}
            title={
              showEquation
                ? 'Clic para alternar entre Forma General y Forma Canónica'
                : 'Ecuación oculta · Clic para volver a mostrarla'
            }
            className={`hidden md:flex items-center gap-3 min-h-[40px] px-3.5 py-1 rounded-xl border transition-colors min-w-0 max-w-[46vw] ${
              showEquation
                ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800'
                : 'border-amber-400/80 dark:border-amber-600/80 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50'
            }`}
          >
            {showEquation ? (
              <>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 shrink-0">
                  {algebraicMode === 'general' ? 'General' : 'Canónica'}
                </span>
                <span className="text-sm lg:text-base font-bold text-slate-950 dark:text-white truncate">
                  <MathFormula latex={activeLatex} />
                </span>
              </>
            ) : (
              <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-200 shrink-0">
                <EyeOff className="w-4 h-4 shrink-0" />
                <span>y = ? · Ecuación oculta</span>
              </span>
            )}
            {liveCoord && (
              <span className="inline-flex items-center gap-1.5 font-math text-xs font-bold text-cyan-700 dark:text-cyan-300 pl-2 border-l border-slate-300 dark:border-slate-600 shrink-0">
                {liveCoord.paused && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[10px] font-sans font-bold uppercase tracking-wide">
                    Pausa
                  </span>
                )}
                {secondBySecond && (simReadout.status === 'running' || simReadout.status === 'paused') && (
                  <span className="px-1.5 py-0.5 rounded bg-cyan-600 text-white text-[10px] font-math font-bold">
                    t = {Math.max(0, Math.floor(liveCoord.x - analysis.xStart + 1e-4))}s
                  </span>
                )}
                <span>
                  ({fmt2(liveCoord.x)}, {fmt2(liveCoord.y)})
                </span>
              </span>
            )}
          </button>

          {/* Right: Audio, Contrast, PWA & Unified Projection Mode */}
          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton onModalOpenChange={setIosModalOpen} />

            <button
              type="button"
              onClick={() => {
                const next = !audioEnabled;
                setAudioEnabled(next);
                if (next) stadiumAudio.unlock();
              }}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                audioEnabled
                  ? 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
              title={audioEnabled ? 'Silenciar ruido ambiental y efectos' : 'Activar ruido ambiental y efectos'}
              aria-label="Alternar sonido"
            >
              {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <span className="hidden xl:inline">{audioEnabled ? 'Sonido' : 'Silencio'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0"
              title="Alternar contraste claro/oscuro para proyector"
              aria-label="Alternar contraste claro/oscuro"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-800" />}
            </button>

            <button
              type="button"
              onClick={() => setManualOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2.5 py-1.5 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              title="Abrir Manual Ejecutivo de Usuario (descargable en HTML y PDF)"
              aria-label="Manual de usuario"
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">Manual</span>
            </button>

            <button
              type="button"
              onClick={handleEnterProjectionMode}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white text-xs font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
              title="Proyectar en pantalla completa y modo pizarrón limpio (F)"
              aria-label="Proyectar en pantalla completa limpia"
            >
              <Presentation className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Proyectar</span>
            </button>
          </div>
        </header>
      )}

      {/* Compact Active Equation Strip on small screens (< md) or during Modo Pizarrón */}
      <div
        className={`pointer-events-none fixed left-3 z-20 transition-all ${
          isBoardMode ? 'top-3 flex' : 'top-[68px] flex md:hidden'
        }`}
      >
        <div className="pointer-events-auto inline-flex items-center gap-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-950 dark:text-white px-3 py-1.5 shadow-md text-xs sm:text-sm font-bold">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {scenario.number}. {scenario.name}
          </span>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          {showEquation ? (
            <MathFormula latex={activeLatex} />
          ) : (
            <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-semibold">
              <EyeOff className="w-3.5 h-3.5 shrink-0" />
              <span>y = ?</span>
            </span>
          )}
          {liveCoord && (
            <>
              <span className="text-slate-300 dark:text-slate-700">|</span>
              <span className="font-math text-xs font-bold text-cyan-700 dark:text-cyan-300">
                {liveCoord.paused ? 'PAUSA ' : ''}({fmt2(liveCoord.x)}, {fmt2(liveCoord.y)})
              </span>
            </>
          )}
        </div>
      </div>

      {/* Celebratory Goal Outcome Banner */}
      {goalToast && (
        <div
          className={`pointer-events-none fixed left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-xs sm:text-sm font-bold shadow-lg transition-all ${
            isBoardMode ? 'top-4' : 'top-[70px]'
          } ${
            goalToast.success
              ? 'bg-emerald-600 border-emerald-400 text-white'
              : 'bg-slate-900 border-slate-700 text-slate-100'
          }`}
        >
          {goalToast.success && <Trophy className="w-4 h-4 text-amber-300 shrink-0" />}
          <span>{goalToast.banner}</span>
        </div>
      )}

      {/* REGION 2: Compact Floating Bottom Action Dock (Windows-style auto-hide in projection mode) */}
      <BottomActionDock
        isAnalysisMode={isAnalysisMode}
        onSelectViewMode={handleSelectViewMode}
        cameraPreset={cameraPreset}
        onSelectCameraPreset={handleSelectCameraPreset}
        onOpenGraph2D={handleOpenGraph}
        onOpenGeoGebra={handleOpenGeoGebra}
        simStatus={simReadout.status}
        secondBySecond={secondBySecond}
        onToggleSecondBySecond={handleToggleSecondBySecond}
        onStepOneSecond={handleStepOneSecond}
        onRunTrajectory={handleRunTrajectory}
        onResetTrajectory={handleResetTrajectory}
        drawerOpen={drawerOpen}
        onToggleDrawer={handleToggleDrawer}
        autoHide={isBoardMode}
      />

      {/* REGION 3: Collapsible Semi-Transparent Right Control Drawer */}
      <RightControlDrawer
        open={drawerOpen}
        onClose={handleCloseDrawer}
        scenario={scenario}
        params={params}
        canonical={canonical}
        analysis={analysis}
        algebraicMode={algebraicMode}
        onAlgebraicModeChange={setAlgebraicMode}
        onGeneralChange={handleGeneralChange}
        onCanonicalChange={handleCanonicalChange}
        onResetParams={handleResetParams}
        toggles={toggles}
        onToggleElement={handleToggleElement}
        onOpenGraph2D={handleOpenGraph}
        onOpenGeoGebra={handleOpenGeoGebra}
        explorerX={explorerX}
        onExplorerXChange={setExplorerX}
        showEquation={showEquation}
        onToggleShowEquation={handleToggleShowEquation}
      />

      {/* Minimal Top-Right Exit & Sport Stepper Chip in Modo Pizarrón */}
      {isBoardMode && (
        <div className="fixed top-3 right-3 z-40 flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm p-1 shadow-lg">
          <button
            type="button"
            onClick={() => handleStepScenario(-1)}
            className="inline-flex items-center justify-center min-w-[34px] min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            title="Deporte anterior"
            aria-label="Deporte anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => handleStepScenario(1)}
            className="inline-flex items-center justify-center min-w-[34px] min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            title="Siguiente deporte"
            aria-label="Siguiente deporte"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !audioEnabled;
              setAudioEnabled(next);
              if (next) stadiumAudio.unlock();
            }}
            className={`inline-flex items-center justify-center min-w-[34px] min-h-[34px] px-2 rounded-lg border text-xs font-semibold transition-colors shrink-0 ${
              audioEnabled
                ? 'bg-sky-600 border-sky-600 text-white'
                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title={audioEnabled ? 'Silenciar audio' : 'Activar audio'}
          >
            {audioEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setPlumonesOpen((prev) => !prev)}
            aria-pressed={plumonesOpen}
            className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-lg border-2 text-xs font-extrabold tracking-tight transition-all whitespace-nowrap shrink-0 ring-2 ${
              plumonesOpen
                ? 'bg-yellow-400 border-yellow-200 ring-yellow-300/80 text-slate-950 shadow-[0_0_16px_rgba(250,204,21,0.55)]'
                : 'bg-yellow-300/95 hover:bg-yellow-400 border-yellow-500 ring-yellow-400/60 text-slate-950 shadow-md'
            }`}
            title={
              plumonesOpen
                ? 'Cerrar barra flotante Plumones'
                : 'Abrir barra flotante de anotaciones Plumones'
            }
          >
            <Highlighter className="w-4 h-4 shrink-0" />
            <span>Plumones</span>
          </button>

          <button
            type="button"
            onClick={handleExitProjectionMode}
            className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            title="Salir de proyección y pantalla completa (Esc / F)"
          >
            <Eye className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>Salir (Esc)</span>
          </button>
        </div>
      )}

      {/* Floating Annotation Toolbar ("Plumones") — enabled ONLY inside Projection Mode */}
      <PlumonesOverlay
        enabled={isBoardMode}
        open={plumonesOpen}
        onClose={handleClosePlumones}
        scenarioId={scenarioId}
      />

      {/* Interactive 2D Graph Modal */}
      <Graph2DModal
        open={graphOpen}
        onClose={handleCloseGraph}
        scenario={scenario}
        analysis={analysis}
        toggles={toggles}
        isDark={isDark}
        explorerX={explorerX}
        onSelectExplorerX={handleSelectExplorerFromGraph}
        pinnedXs={pinnedXs}
        onPinnedXsChange={setPinnedXs}
        onOpenGeoGebra={handleOpenGeoGebraFromGraph}
        showEquation={showEquation}
      />

      {/* Embedded GeoGebra Modal + .ggb Export */}
      <GeoGebraModal
        open={geogebraOpen}
        onClose={handleCloseGeoGebra}
        scenario={scenario}
        analysis={analysis}
        explorerX={explorerX}
        pinnedXs={pinnedXs}
        showEquation={showEquation}
      />

      {/* Executive User Manual Modal (HTML & PDF) */}
      <ManualModal open={manualOpen} onClose={handleCloseManual} />

      <OfflineBanner />
    </div>
  );
}
