import {
  BookOpen,
  Compass,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  Keyboard,
  LineChart,
  Presentation,
  Timer,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import {
  buildExecutiveManualHtml,
  downloadExecutiveManualHtml,
  downloadExecutiveManualPdf,
  getManualScenarioRows,
  KEYBOARD_SHORTCUTS,
} from '../utils/userManualGenerator';

interface ManualModalProps {
  open: boolean;
  onClose: () => void;
}

export function ManualModal({ open, onClose }: ManualModalProps) {
  const rows = useMemo(() => getManualScenarioRows(), []);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const handleOpenHtmlNewTab = () => {
    const html = buildExecutiveManualHtml();
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-2 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Manual Ejecutivo de Usuario"
    >
      <div className="flex flex-col w-full max-w-[1100px] h-[min(92vh,820px)] rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden">
        {/* Sticky Executive Action Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-900 text-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5 text-sky-300" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                Guía Ejecutiva de Operación Docente
              </div>
              <h2 className="font-display text-sm sm:text-base font-bold truncate">
                Manual de Usuario · Parábola 3D
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={downloadExecutiveManualPdf}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition-colors"
              title="Generar y descargar Guía Ejecutiva en PDF"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>Descargar PDF</span>
            </button>

            <button
              type="button"
              onClick={downloadExecutiveManualHtml}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors"
              title="Descargar archivo HTML independiente listo para compartir o imprimir"
            >
              <Download className="w-4 h-4 shrink-0" />
              <FileCode2 className="w-3.5 h-3.5 hidden sm:inline shrink-0" />
              <span>Descargar HTML</span>
            </button>

            <button
              type="button"
              onClick={handleOpenHtmlNewTab}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-600 bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold transition-colors"
              title="Abrir manual HTML en una nueva pestaña del navegador"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Vista HTML</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold transition-colors"
            >
              <X className="w-4 h-4" />
              <span>Cerrar</span>
            </button>
          </div>
        </div>

        {/* Scrollable Executive Manual Body */}
        <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-950 p-4 sm:p-7 space-y-7">
          {/* Executive Hero Cover Card */}
          <section className="rounded-2xl bg-gradient-to-br from-slate-900 via-blue-950 to-sky-900 text-white p-6 sm:p-8 border-b-4 border-amber-400 shadow-xl">
            <div className="inline-block px-2.5 py-1 rounded-md bg-sky-400/15 border border-sky-300/30 text-[11px] font-bold uppercase tracking-widest text-sky-300 mb-3">
              Edición Docente · Proyección en Aula
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              Parábola 3D · Deporte y Álgebra
            </h1>
            <p className="mt-2 text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">
              Guía ejecutiva para conducir demostraciones en clase sobre la función cuadrática cóncava hacia abajo (
              <span className="font-math text-sky-200">y = ax² + bx + c</span>, con{' '}
              <span className="font-math text-sky-200">a &lt; 0</span>) conectando simulación física 3D, tabla cartesiana y GeoGebra.
            </p>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-6">
              {[
                ['10 Escenarios', 'Grupos A (c = 0) y B (c > 0)'],
                ['Enteros Exactos', 'Coeficientes, vértices y raíces'],
                ['3 Vistas Activas', '3D · Plano 2D · Gráfica 2D'],
                ['GeoGebra (.ggb)', 'Puntos fijados sincronizados'],
              ].map(([val, lbl]) => (
                <div
                  key={val}
                  className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5"
                >
                  <div className="font-display text-base sm:text-lg font-bold text-white">{val}</div>
                  <div className="text-[11px] text-slate-300">{lbl}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Key Workflows Grid */}
          <section className="space-y-3">
            <h3 className="font-display text-lg font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-slate-900 dark:bg-sky-600 text-white text-xs">
                1
              </span>
              <span>Capacidades Clave de Operación</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-sm text-sky-700 dark:text-sky-300">
                  <Timer className="w-4 h-4 shrink-0" />
                  <span>Trayectoria Segundo a Segundo (1s/pt y Paso 1s)</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Activa <strong>1s/pt</strong> para recorrer la parábola a 1 unidad por segundo dejando marcadores luminosos <span className="font-math">(x, y)</span>. Con <strong>Paso 1s</strong> (tecla <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-math text-xs">S</kbd>), avanza un segundo y pausa automáticamente en el siguiente punto entero.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-sm text-emerald-700 dark:text-emerald-300">
                  <LineChart className="w-4 h-4 shrink-0" />
                  <span>Gráfica 2D Local y Tabla Ordenada</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Mueve el puntero sobre la gráfica para explorar con el punto azul dinámico. Haz <strong>doble clic</strong> para fijar un punto y ordenarlo automáticamente de menor a mayor en <span className="font-math">x</span> dentro de la tabla derecha; haz <strong>un clic</strong> sobre cualquier punto fijado para eliminarlo.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-sm text-indigo-700 dark:text-indigo-300">
                  <Compass className="w-4 h-4 shrink-0" />
                  <span>Transferencia Completa a GeoGebra</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Al abrir <strong>GeoGebra</strong>, se envían automáticamente la función <span className="font-math">f(x)</span>, el vértice <span className="font-math">V</span>, el eje de simetría, las raíces, <span className="font-math">(0, c)</span> y <strong>todos los puntos <span className="font-math">P₁, P₂…</span> fijados en la Gráfica 2D</strong>. Además puedes descargar el archivo <strong>.ggb</strong> para GeoGebra de escritorio.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-sm text-amber-700 dark:text-amber-300">
                  <Presentation className="w-4 h-4 shrink-0" />
                  <span>Modo Proyectar (Barra Auto-ocultable)</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  En pantalla completa (<strong>Proyectar</strong> o tecla <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-math text-xs">F</kbd>), la barra inferior se oculta sola como la barra de tareas de Windows. Acerca el puntero al borde inferior para desplegar controles y abrir el <strong>Panel</strong> sin salir de la proyección.
                </p>
              </div>
            </div>
          </section>

          {/* Master Scenarios Table */}
          <section className="space-y-3">
            <h3 className="font-display text-lg font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-slate-900 dark:bg-sky-600 text-white text-xs">
                2
              </span>
              <span>Catálogo Maestro de los 10 Escenarios Deportivos</span>
            </h3>

            <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-x-auto shadow-sm">
              <table className="w-full text-xs sm:text-sm border-collapse min-w-[740px]">
                <thead className="bg-slate-900 text-white text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3 text-center">#</th>
                    <th className="py-2.5 px-2.5 text-left">Grupo</th>
                    <th className="py-2.5 px-3 text-left">Escenario Deportivo</th>
                    <th className="py-2.5 px-3 text-left">Forma General</th>
                    <th className="py-2.5 px-3 text-left">Forma Canónica</th>
                    <th className="py-2.5 px-3 text-left">Vértice</th>
                    <th className="py-2.5 px-3 text-left">Raíces</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {rows.map((r, idx) => (
                    <tr
                      key={r.number}
                      className={
                        idx % 2 === 0
                          ? 'bg-white dark:bg-slate-900'
                          : 'bg-slate-50 dark:bg-slate-950/60'
                      }
                    >
                      <td className="py-2.5 px-3 text-center font-math font-bold">{r.number}</td>
                      <td className="py-2.5 px-2.5">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                            r.group === 'A'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {r.group}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                        {r.name}
                      </td>
                      <td className="py-2.5 px-3 font-math font-bold text-sky-700 dark:text-sky-300 whitespace-nowrap">
                        {r.generalEq}
                      </td>
                      <td className="py-2.5 px-3 font-math font-bold text-amber-700 dark:text-amber-300 whitespace-nowrap">
                        {r.canonicalEq}
                      </td>
                      <td className="py-2.5 px-3 font-math font-semibold whitespace-nowrap">
                        {r.vertex}
                      </td>
                      <td className="py-2.5 px-3 font-math font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                        {r.roots}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Keyboard Shortcuts */}
          <section className="space-y-3">
            <h3 className="font-display text-lg font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-slate-900 dark:bg-sky-600 text-white text-xs">
                3
              </span>
              <Keyboard className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>Atajos de Teclado en Aula</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {KEYBOARD_SHORTCUTS.map((sc) => (
                <div
                  key={sc.key}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-col gap-1.5"
                >
                  <kbd className="self-start px-2 py-0.5 rounded-md bg-slate-900 dark:bg-sky-700 text-white font-math text-xs font-bold">
                    {sc.key}
                  </kbd>
                  <span className="text-xs text-slate-700 dark:text-slate-300 leading-snug">
                    {sc.action}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
