import {
  ArrowUpRight,
  Calculator,
  ChevronRight,
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  GitCommitHorizontal,
  LineChart,
  Minus,
  MoveHorizontal,
  Plus,
  RotateCcw,
  Sparkles,
  Table2,
  Target,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { evaluateSlope, evaluateY, fmt2 } from '../math/quadraticMath';

function fmtTableNum(v: number): string {
  const rounded = Math.round(v);
  if (Math.abs(v - rounded) < 0.005) {
    return String(Object.is(rounded, -0) ? 0 : rounded);
  }
  return fmt2(v);
}
import type {
  AlgebraicMode,
  AnalysisToggles,
  CanonicalParams,
  QuadraticAnalysis,
  QuadraticParams,
  ScenarioPreset,
} from '../types/quadratic';
import { MathFormula, toLatexCanonical, toLatexGeneral } from './MathFormula';

type DrawerTab = 'equation' | 'elements' | 'table';

interface RightControlDrawerProps {
  open: boolean;
  onClose: () => void;
  scenario: ScenarioPreset;
  params: QuadraticParams;
  canonical: CanonicalParams;
  analysis: QuadraticAnalysis;
  algebraicMode: AlgebraicMode;
  onAlgebraicModeChange: (mode: AlgebraicMode) => void;
  onGeneralChange: (next: Partial<QuadraticParams>) => void;
  onCanonicalChange: (next: Partial<CanonicalParams>) => void;
  onResetParams: () => void;
  toggles: AnalysisToggles;
  onToggleElement: (key: keyof AnalysisToggles) => void;
  onOpenGraph2D: () => void;
  onOpenGeoGebra: () => void;
  explorerX: number;
  onExplorerXChange: (x: number) => void;
  showEquation: boolean;
  onToggleShowEquation: () => void;
}

interface StepSliderRowProps {
  label: string;
  symbol: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (val: number) => void;
}

function StepSliderRow({
  label,
  symbol,
  value,
  min,
  max,
  step,
  unit = '',
  onChange,
}: StepSliderRowProps) {
  const clamp = (v: number) => {
    const clamped = Math.max(min, Math.min(max, v));
    return Number(clamped.toFixed(4));
  };

  return (
    <div className="space-y-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white/55 dark:bg-slate-950/45 p-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-800 dark:text-slate-200">
          <span className="font-math font-bold text-sky-700 dark:text-sky-300 mr-1.5">{symbol}</span>
          {label}
        </span>
        <span className="font-math font-bold text-slate-950 dark:text-white">
          {fmt2(value)}
          {unit ? ` ${unit}` : ''}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(clamp(value - step))}
          aria-label={`Disminuir ${label}`}
          className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 active:scale-95 transition-all shrink-0"
        >
          <Minus className="w-4 h-4" />
        </button>

        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={Math.max(min, Math.min(max, value))}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          aria-label={label}
          className="math-slider flex-1 bg-slate-300 dark:bg-slate-700"
        />

        <button
          type="button"
          onClick={() => onChange(clamp(value + step))}
          aria-label={`Aumentar ${label}`}
          className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 active:scale-95 transition-all shrink-0"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

interface TabulationRow {
  id: string;
  x: number;
  y: number;
  tag: string;
  tone: 'grid' | 'root' | 'intercept' | 'vertex' | 'symmetric';
}

function buildParabolaTabulation(analysis: QuadraticAnalysis): {
  rows: TabulationRow[];
  step: number;
} {
  const minX = analysis.x1 !== null ? analysis.x1 : 0;
  const maxX = analysis.xEnd;
  const span = Math.max(1, maxX - minX);
  const niceSteps = span >= 4 ? [1, 2, 4, 5, 10] : [0.5, 1];
  const step = niceSteps.find((s) => span / s <= 14) ?? Math.max(5, Math.ceil(span / 12));

  const rows: TabulationRow[] = [];
  const pushUniqueNotable = (
    x: number,
    y: number,
    tag: string,
    tone: TabulationRow['tone'],
  ) => {
    const existing = rows.find((r) => Math.abs(r.x - x) < 0.05);
    if (existing) {
      if (tone === 'vertex') {
        existing.tag = tag;
        existing.tone = tone;
      } else if (!existing.tag.includes(tag) && existing.tone === 'root' && tone === 'intercept') {
        existing.tag = 'Inicio / Raíz x₁';
      }
      return;
    }
    rows.push({
      id: `notable-${tone}-${x.toFixed(3)}`,
      x,
      y,
      tag,
      tone,
    });
  };

  if (analysis.x1 !== null) {
    pushUniqueNotable(analysis.x1, 0, 'Raíz x₁', 'root');
  }
  if (analysis.c > 0.02) {
    pushUniqueNotable(0, analysis.c, 'Ordenada (0, c)', 'intercept');
  } else {
    pushUniqueNotable(0, analysis.c, 'Inicio (0, 0)', 'intercept');
  }
  if (analysis.h >= minX - 0.05 && analysis.h <= maxX + 0.05) {
    pushUniqueNotable(analysis.h, analysis.k, 'Vértice (h, k)', 'vertex');
  }
  if (analysis.c > 0.02) {
    const symX = 2 * analysis.h;
    if (symX > 0.05 && symX < maxX - 0.05) {
      pushUniqueNotable(
        symX,
        evaluateY(analysis.a, analysis.b, analysis.c, symX),
        'Simétrico (2h, c)',
        'symmetric',
      );
    }
  }
  pushUniqueNotable(maxX, 0, 'Raíz x₂', 'root');

  const minGridGap = Math.max(0.14, step * 0.28);
  const firstTick = Math.ceil(minX / step) * step;
  for (let gx = firstTick; gx <= maxX + 1e-6; gx += step) {
    const roundedX = Number(gx.toFixed(4));
    if (rows.some((r) => Math.abs(r.x - roundedX) < minGridGap)) continue;
    rows.push({
      id: `grid-${roundedX.toFixed(3)}`,
      x: roundedX,
      y: evaluateY(analysis.a, analysis.b, analysis.c, roundedX),
      tag: 'Parábola',
      tone: 'grid',
    });
  }

  rows.sort((p, q) => p.x - q.x);
  return { rows, step };
}

export function RightControlDrawer({
  open,
  onClose,
  scenario,
  params,
  canonical,
  analysis,
  algebraicMode,
  onAlgebraicModeChange,
  onGeneralChange,
  onCanonicalChange,
  onResetParams,
  toggles,
  onToggleElement,
  onOpenGraph2D,
  onOpenGeoGebra,
  explorerX,
  onExplorerXChange,
  showEquation,
  onToggleShowEquation,
}: RightControlDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>('equation');
  const [isTranslucent, setIsTranslucent] = useState(true);
  const rowRefs = useRef<Map<number, HTMLTableRowElement>>(new Map());

  const explorerMin = analysis.x1 !== null ? analysis.x1 : 0;
  const explorerMax = analysis.xEnd;
  const explorerStep = explorerMax - explorerMin <= 14 ? 0.25 : 0.5;
  const explorerY = evaluateY(analysis.a, analysis.b, analysis.c, explorerX);
  const explorerSlope = evaluateSlope(analysis.a, analysis.b, explorerX);

  const { rows: tabulationRows, step: tableStep } = useMemo(
    () => buildParabolaTabulation(analysis),
    [analysis],
  );

  const activeRowIndex = useMemo(() => {
    if (tabulationRows.length === 0) return -1;
    let bestIdx = 0;
    let bestDist = Math.abs(tabulationRows[0].x - explorerX);
    for (let i = 1; i < tabulationRows.length; i++) {
      const dist = Math.abs(tabulationRows[i].x - explorerX);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return bestIdx;
  }, [tabulationRows, explorerX]);

  useEffect(() => {
    if (!open || activeTab !== 'table' || activeRowIndex < 0) return;
    const rowEl = rowRefs.current.get(activeRowIndex);
    rowEl?.scrollIntoView({ block: 'nearest' });
  }, [open, activeTab, activeRowIndex]);

  const toggleItems: Array<{
    key: keyof AnalysisToggles;
    label: string;
    colorClass: string;
    icon: typeof Target;
  }> = [
    { key: 'vertex', label: 'Vértice (h, k)', colorClass: 'bg-amber-500', icon: Sparkles },
    { key: 'symmetryAxis', label: 'Eje de simetría (x = h)', colorClass: 'bg-purple-500', icon: MoveHorizontal },
    { key: 'roots', label: 'Raíces (y = 0)', colorClass: 'bg-emerald-500', icon: GitCommitHorizontal },
    { key: 'yIntercept', label: 'Ordenada al origen (0, c)', colorClass: 'bg-rose-500', icon: Target },
    { key: 'explorer', label: 'Explorador de puntos', colorClass: 'bg-cyan-500', icon: Crosshair },
    { key: 'tangentVectors', label: 'Vectores tangentes (dy/dx)', colorClass: 'bg-teal-500', icon: ArrowUpRight },
  ];

  return (
    <aside
      aria-label="Panel lateral de parámetros algebraicos y análisis"
      aria-hidden={!open}
      className={`fixed top-[58px] right-0 bottom-0 z-30 w-[min(336px,90vw)] flex flex-col border-l border-slate-300/80 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 shadow-2xl transition-all duration-200 ease-out ${
        isTranslucent
          ? 'bg-white/70 dark:bg-slate-900/72 backdrop-blur-md'
          : 'bg-white dark:bg-slate-900'
      } ${open ? 'translate-x-0 pointer-events-auto' : 'translate-x-full pointer-events-none'}`}
    >
      {/* Drawer Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/50 dark:bg-slate-950/50 shrink-0">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Escenario {scenario.number} · Grupo {scenario.group}
          </div>
          <h2 className="font-display text-sm font-bold truncate">{scenario.name}</h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsTranslucent((v) => !v)}
            className={`inline-flex items-center justify-center min-w-[36px] min-h-[36px] px-2 rounded-lg border text-xs font-semibold transition-colors shrink-0 ${
              isTranslucent
                ? 'border-sky-500/70 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
            title={
              isTranslucent
                ? 'Modo translúcido activo (clic para fondo sólido)'
                : 'Fondo sólido activo (clic para modo translúcido)'
            }
            aria-label="Alternar transparencia del panel"
          >
            <Eye className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-800/80 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
            title="Plegar panel lateral (P)"
          >
            <span>Plegar</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 3-Tab Navigation */}
      <div className="grid grid-cols-3 gap-1 p-2 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-100/50 dark:bg-slate-950/35 shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab('equation')}
          className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
            activeTab === 'equation'
              ? 'bg-sky-600 text-white shadow-sm'
              : 'text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
          }`}
        >
          <Calculator className="w-3.5 h-3.5 shrink-0" />
          <span>Ecuación</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('elements')}
          className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
            activeTab === 'elements'
              ? 'bg-sky-600 text-white shadow-sm'
              : 'text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>Elementos</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('table')}
          className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
            activeTab === 'table'
              ? 'bg-sky-600 text-white shadow-sm'
              : 'text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
          }`}
        >
          <Table2 className="w-3.5 h-3.5 shrink-0" />
          <span>Tabulación</span>
        </button>
      </div>

      {/* Scrollable Drawer Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {activeTab === 'equation' && (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => onAlgebraicModeChange('general')}
                  className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    algebraicMode === 'general'
                      ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Forma General
                </button>
                <button
                  type="button"
                  onClick={() => onAlgebraicModeChange('canonical')}
                  className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    algebraicMode === 'canonical'
                      ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Forma Canónica
                </button>
              </div>

              <button
                type="button"
                onClick={onResetParams}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                title="Restaurar parámetros originales del deporte"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restaurar</span>
              </button>
            </div>

            {/* Visibility Toggle for Quadratic Association Exercises */}
            <button
              type="button"
              onClick={onToggleShowEquation}
              aria-pressed={showEquation}
              className={`w-full flex items-center justify-between gap-2 min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                showEquation
                  ? 'border-sky-300 dark:border-sky-700 bg-sky-50/90 dark:bg-sky-950/50 text-sky-900 dark:text-sky-100 hover:bg-sky-100/90 dark:hover:bg-sky-900/50'
                  : 'border-amber-400 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-900/60'
              }`}
              title={
                showEquation
                  ? 'Ocultar la ecuación en pantalla para ejercicios de asociación cuadrática'
                  : 'Volver a mostrar la ecuación en pantalla'
              }
            >
              <span className="flex items-center gap-2 min-w-0 text-left">
                {showEquation ? (
                  <Eye className="w-4 h-4 shrink-0 text-sky-600 dark:text-sky-400" />
                ) : (
                  <EyeOff className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                )}
                <span className="leading-tight">
                  <span className="block">Ecuación en pantalla</span>
                  <span className="block text-[10.5px] font-medium opacity-75">
                    {showEquation ? 'Visible en vista principal y gráficas' : 'Oculta · Modo asociación'}
                  </span>
                </span>
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold uppercase tracking-wide shrink-0 ${
                  showEquation
                    ? 'bg-sky-600 text-white'
                    : 'bg-amber-500 text-white'
                }`}
              >
                {showEquation ? 'Visible' : 'Oculta'}
              </span>
            </button>

            {algebraicMode === 'general' ? (
              <div className="space-y-2.5">
                <StepSliderRow
                  symbol="a"
                  label="Concavidad (a < 0)"
                  value={params.a}
                  min={scenario.ranges.a.min}
                  max={scenario.ranges.a.max}
                  step={scenario.ranges.a.step}
                  onChange={(val) => onGeneralChange({ a: val })}
                />
                <StepSliderRow
                  symbol="b"
                  label="Término lineal"
                  value={params.b}
                  min={scenario.ranges.b.min}
                  max={scenario.ranges.b.max}
                  step={scenario.ranges.b.step}
                  onChange={(val) => onGeneralChange({ b: val })}
                />
                <StepSliderRow
                  symbol="c"
                  label="Ordenada al origen"
                  value={params.c}
                  min={scenario.ranges.c.min}
                  max={scenario.ranges.c.max}
                  step={scenario.ranges.c.step}
                  onChange={(val) => onGeneralChange({ c: val })}
                />
              </div>
            ) : (
              <div className="space-y-2.5">
                <StepSliderRow
                  symbol="a"
                  label="Abertura (a < 0)"
                  value={canonical.a}
                  min={scenario.ranges.a.min}
                  max={scenario.ranges.a.max}
                  step={scenario.ranges.a.step}
                  onChange={(val) => onCanonicalChange({ a: val })}
                />
                <StepSliderRow
                  symbol="h"
                  label="Abscisa del vértice"
                  value={canonical.h}
                  min={scenario.ranges.h.min}
                  max={scenario.ranges.h.max}
                  step={scenario.ranges.h.step}
                  onChange={(val) => onCanonicalChange({ h: val })}
                />
                <StepSliderRow
                  symbol="k"
                  label="Altura máxima"
                  value={canonical.k}
                  min={scenario.ranges.k.min}
                  max={scenario.ranges.k.max}
                  step={scenario.ranges.k.step}
                  onChange={(val) => onCanonicalChange({ k: val })}
                />
              </div>
            )}

            {/* Live KaTeX Equivalency Card */}
            <div className="rounded-xl border border-slate-300/80 dark:border-slate-700/80 bg-white/55 dark:bg-slate-950/50 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Equivalencia algebraica
                </span>
                {!showEquation && (
                  <span className="text-[10.5px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                    Oculta
                  </span>
                )}
              </div>

              {showEquation ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm text-sky-800 dark:text-sky-300 font-semibold overflow-x-auto">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                      General:
                    </span>
                    <MathFormula latex={toLatexGeneral(analysis.a, analysis.b, analysis.c)} />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-sm text-amber-800 dark:text-amber-300 font-semibold overflow-x-auto">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                      Canónica:
                    </span>
                    <MathFormula latex={toLatexCanonical(analysis.a, analysis.h, analysis.k)} />
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-amber-400/80 dark:border-amber-600/80 bg-amber-50/70 dark:bg-amber-950/35 px-3 py-3 text-xs font-semibold text-amber-800 dark:text-amber-200">
                  <EyeOff className="w-4 h-4 shrink-0" />
                  <span>y = ? · Ecuación oculta</span>
                </div>
              )}

              <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800/80 px-2.5 py-1.5">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Altura máx (k)</div>
                  <div className="font-math font-bold text-slate-900 dark:text-white">{fmtTableNum(analysis.k)}</div>
                </div>
                <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800/80 px-2.5 py-1.5">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Alcance (x₂)</div>
                  <div className="font-math font-bold text-slate-900 dark:text-white">{fmtTableNum(analysis.xEnd)}</div>
                </div>
                <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800/80 px-2.5 py-1.5">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Eje (x = h)</div>
                  <div className="font-math font-bold text-slate-900 dark:text-white">{fmtTableNum(analysis.h)}</div>
                </div>
                <div className="rounded-lg bg-white/70 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800/80 px-2.5 py-1.5">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Discriminante Δ</div>
                  <div className="font-math font-bold text-slate-900 dark:text-white">
                    {fmtTableNum(analysis.discriminant)}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {activeTab === 'elements' && (
          <div className="space-y-3">
            <div className="space-y-2">
              {toggleItems.map(({ key, label, colorClass, icon: Icon }) => {
                const active = toggles[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onToggleElement(key)}
                    aria-pressed={active}
                    className={`w-full flex items-center justify-between gap-2 min-h-[44px] px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                        : 'bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-3 h-3 rounded-sm shrink-0 ${colorClass}`} />
                      <Icon className="w-4 h-4 shrink-0 opacity-85" />
                      <span className="truncate">{label}</span>
                    </span>
                    <span className="text-[11px] font-bold uppercase tracking-wide opacity-80 shrink-0">
                      {active ? 'Activo' : 'Oculto'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Los <strong>Vectores tangentes</strong> ilustran el avance horizontal{' '}
              <MathFormula latex="\Delta x" />, la razón de cambio{' '}
              <MathFormula latex="\frac{dy}{dx} = 2ax + b" /> y la recta tangente instantánea sobre la curva.
            </div>
          </div>
        )}

        {activeTab === 'table' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-300/80 dark:border-slate-700/80 bg-white/55 dark:bg-slate-950/50 p-3 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-cyan-700 dark:text-cyan-300">Explorador en la curva</span>
                <span className="font-math font-bold text-slate-950 dark:text-white">
                  ({fmtTableNum(explorerX)}, {fmtTableNum(explorerY)})
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!toggles.explorer) onToggleElement('explorer');
                    onExplorerXChange(Math.max(explorerMin, Number((explorerX - explorerStep).toFixed(2))));
                  }}
                  aria-label="Retroceder punto explorado"
                  className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0"
                >
                  <Minus className="w-4 h-4" />
                </button>

                <input
                  type="range"
                  min={explorerMin}
                  max={explorerMax}
                  step={Math.max(0.05, (explorerMax - explorerMin) / 100)}
                  value={Math.max(explorerMin, Math.min(explorerMax, explorerX))}
                  onChange={(e) => {
                    if (!toggles.explorer) onToggleElement('explorer');
                    onExplorerXChange(parseFloat(e.target.value));
                  }}
                  aria-label="Posición horizontal x del explorador"
                  className="math-slider flex-1 bg-cyan-200 dark:bg-cyan-900"
                />

                <button
                  type="button"
                  onClick={() => {
                    if (!toggles.explorer) onToggleElement('explorer');
                    onExplorerXChange(Math.min(explorerMax, Number((explorerX + explorerStep).toFixed(2))));
                  }}
                  aria-label="Avanzar punto explorado"
                  className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                <span className="text-slate-600 dark:text-slate-400">
                  Pendiente:{' '}
                  <strong className="font-math text-emerald-700 dark:text-emerald-300">
                    dy/dx = {fmtTableNum(explorerSlope)}
                  </strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onOpenGraph2D}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs transition-colors"
                  >
                    <LineChart className="w-3.5 h-3.5" />
                    <span>Gráfica 2D</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenGeoGebra}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-colors"
                    title="Abrir en GeoGebra o descargar archivo .ggb"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>GeoGebra</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 overflow-hidden bg-white/60 dark:bg-slate-900/60">
              <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/50 dark:bg-slate-950/50 text-[11px]">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Puntos de la parábola ({tabulationRows.length})
                </span>
                <span className="font-math text-slate-500 dark:text-slate-400">
                  Δx = {tableStep}
                </span>
              </div>

              <div className="max-h-[300px] overflow-y-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 z-10 bg-slate-100/95 dark:bg-slate-800/95 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="text-right font-semibold py-2 px-2.5">x</th>
                      <th className="text-right font-semibold py-2 px-2.5">y</th>
                      <th className="text-left font-semibold py-2 px-2.5">Punto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {tabulationRows.map((row, idx) => {
                      const isActive = idx === activeRowIndex;
                      const isExact = isActive && Math.abs(row.x - explorerX) <= Math.max(0.08, tableStep * 0.12);
                      const badgeStyle =
                        row.tone === 'vertex'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                          : row.tone === 'root'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                            : row.tone === 'intercept'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                              : row.tone === 'symmetric'
                                ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300 border-purple-300 dark:border-purple-700'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700';

                      return (
                        <tr
                          key={row.id}
                          ref={(el) => {
                            if (el) rowRefs.current.set(idx, el);
                            else rowRefs.current.delete(idx);
                          }}
                          onClick={() => {
                            if (!toggles.explorer) onToggleElement('explorer');
                            onExplorerXChange(row.x);
                          }}
                          className={`cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-cyan-50 dark:bg-cyan-950/75 shadow-[inset_4px_0_0_0_#06b6d4]'
                              : 'hover:bg-sky-50/80 dark:hover:bg-sky-950/40'
                          }`}
                        >
                          <td className="py-2 px-2.5 text-right font-math font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            <span className="inline-flex items-center justify-end gap-1.5">
                              {isActive && (
                                <span
                                  className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                                    isExact ? 'bg-cyan-500' : 'bg-cyan-400/75'
                                  }`}
                                  title={isExact ? 'Punto seleccionado' : 'Punto tabulado más cercano'}
                                />
                              )}
                              <span>{fmtTableNum(row.x)}</span>
                            </span>
                          </td>
                          <td
                            className={`py-2 px-2.5 text-right font-math font-bold whitespace-nowrap ${
                              isActive
                                ? 'text-cyan-700 dark:text-cyan-300'
                                : 'text-sky-700 dark:text-sky-300'
                            }`}
                          >
                            {fmtTableNum(row.y)}
                          </td>
                          <td className="py-2 px-2.5">
                            <div className="flex items-center justify-between gap-1.5">
                              <span
                                className={`inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-semibold whitespace-nowrap ${badgeStyle}`}
                              >
                                {row.tag}
                              </span>
                              {isActive && (
                                <span className="text-[10px] font-bold text-cyan-700 dark:text-cyan-300 whitespace-nowrap">
                                  {isExact ? 'Activo' : '≈'}
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Pedagogical Context Box (hidden while equation is masked so it doesn't reveal the formula) */}
        {showEquation && (
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white/55 dark:bg-slate-950/45 p-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {scenario.pedagogicalTip}
          </div>
        )}
      </div>
    </aside>
  );
}
