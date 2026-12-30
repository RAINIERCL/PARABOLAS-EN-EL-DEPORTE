import { jsPDF } from 'jspdf';
import { SCENARIOS } from '../data/scenarios';
import {
  analyzeQuadratic,
  fmt2,
  formatCanonicalEquation,
  formatGeneralEquation,
} from '../math/quadraticMath';

export interface ManualScenarioRow {
  number: number;
  group: 'A' | 'B';
  name: string;
  generalEq: string;
  canonicalEq: string;
  vertex: string;
  roots: string;
  yIntercept: string;
  tip: string;
}

export function getManualScenarioRows(): ManualScenarioRow[] {
  return SCENARIOS.map((sc) => {
    const an = analyzeQuadratic(sc.initialParams);
    return {
      number: sc.number,
      group: sc.group,
      name: sc.name,
      generalEq: formatGeneralEquation(an.a, an.b, an.c),
      canonicalEq: formatCanonicalEquation(an.a, an.h, an.k),
      vertex: `(${fmt2(an.h)}, ${fmt2(an.k)})`,
      roots:
        an.x1 !== null
          ? `x₁ = ${fmt2(an.x1)}, x₂ = ${fmt2(an.xEnd)}`
          : `x₂ = ${fmt2(an.xEnd)}`,
      yIntercept: `(0, ${fmt2(an.c)})`,
      tip: sc.pedagogicalTip,
    };
  });
}

export const KEYBOARD_SHORTCUTS: Array<{ key: string; action: string }> = [
  { key: 'Espacio', action: 'Ejecutar, pausar o reanudar la trayectoria del proyectil.' },
  { key: 'S', action: 'Avanzar exactamente 1 segundo (Paso 1s) y pausar en el siguiente punto entero.' },
  { key: 'R', action: 'Reiniciar la escena y devolver el proyectil al punto de salida.' },
  { key: 'A', action: 'Alternar entre maqueta 3D y vista ortogonal Plano 2D sobre el escenario.' },
  { key: 'G', action: 'Abrir o cerrar la Gráfica 2D interactiva con tabla ordenada de puntos.' },
  { key: 'P', action: 'Mostrar u ocultar el panel derecho de Ecuación, Elementos y Tabulación.' },
  { key: 'F', action: 'Entrar o salir del Modo Proyectar / pantalla completa (con barra auto-ocultable).' },
  { key: '1 – 4', action: 'Cambiar rápidamente entre los 4 ángulos predefinidos de cámara 3D.' },
  { key: 'Esc', action: 'Cerrar modales abiertos o salir del modo de proyección.' },
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a self-contained, executive-grade, print-ready HTML User Manual.
 */
export function buildExecutiveManualHtml(): string {
  const rows = getManualScenarioRows();
  const dateLabel = new Date().toLocaleDateString('es-MX', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const scenarioRowsHtml = rows
    .map(
      (r) => `
      <tr>
        <td class="num">${r.number}</td>
        <td>
          <span class="badge ${r.group === 'A' ? 'badge-a' : 'badge-b'}">Grupo ${r.group}</span>
        </td>
        <td><strong>${escapeHtml(r.name)}</strong></td>
        <td class="mono eq-blue">${escapeHtml(r.generalEq)}</td>
        <td class="mono eq-amber">${escapeHtml(r.canonicalEq)}</td>
        <td class="mono">${escapeHtml(r.vertex)}</td>
        <td class="mono">${escapeHtml(r.roots)}</td>
      </tr>`,
    )
    .join('');

  const shortcutsHtml = KEYBOARD_SHORTCUTS.map(
    (s) => `
      <div class="shortcut-card">
        <kbd>${escapeHtml(s.key)}</kbd>
        <span>${escapeHtml(s.action)}</span>
      </div>`,
  ).join('');

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Manual Ejecutivo de Usuario · Parábola 3D</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600;700&family=Outfit:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap');
    :root {
      --navy: #0f172a;
      --slate: #1e293b;
      --blue: #0284c7;
      --indigo: #4f46e5;
      --amber: #d97706;
      --emerald: #059669;
      --border: #cbd5e1;
      --bg: #f8fafc;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
      color: #0f172a;
      background: #e2e8f0;
      line-height: 1.58;
      -webkit-font-smoothing: antialiased;
    }
    .page {
      max-width: 1020px;
      margin: 28px auto;
      background: #ffffff;
      border-radius: 18px;
      overflow: hidden;
      box-shadow: 0 24px 60px rgba(15, 23, 42, 0.16);
    }
    .cover {
      background: linear-gradient(135deg, #0f172a 0%, #172554 58%, #0369a1 100%);
      color: #ffffff;
      padding: 46px 48px 40px;
      position: relative;
      border-bottom: 5px solid #f59e0b;
    }
    .cover-kicker {
      display: inline-block;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #38bdf8;
      background: rgba(56, 189, 248, 0.14);
      border: 1px solid rgba(56, 189, 248, 0.35);
      padding: 5px 12px;
      border-radius: 6px;
      margin-bottom: 16px;
    }
    .cover h1 {
      font-family: 'Outfit', sans-serif;
      font-size: 36px;
      line-height: 1.12;
      margin: 0 0 10px;
      letter-spacing: -0.02em;
    }
    .cover p.subtitle {
      margin: 0;
      font-size: 16px;
      color: #cbd5e1;
      max-width: 720px;
    }
    .cover-meta {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 14px;
      margin-top: 28px;
    }
    .kpi {
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 10px;
      padding: 12px 14px;
    }
    .kpi .val {
      font-family: 'Outfit', sans-serif;
      font-size: 20px;
      font-weight: 700;
      color: #ffffff;
    }
    .kpi .lbl {
      font-size: 11px;
      color: #94a3b8;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      margin-top: 2px;
    }
    .content {
      padding: 38px 48px 46px;
    }
    h2 {
      font-family: 'Outfit', sans-serif;
      font-size: 21px;
      color: #0f172a;
      margin: 34px 0 14px;
      padding-bottom: 8px;
      border-bottom: 2px solid #e2e8f0;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    h2:first-child { margin-top: 0; }
    .sec-num {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      border-radius: 7px;
      background: #0f172a;
      color: #38bdf8;
      font-size: 13px;
      font-weight: 800;
      flex-shrink: 0;
    }
    p { margin: 0 0 12px; color: #334155; font-size: 14.5px; }
    .grid-3 {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
      margin: 16px 0;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
      margin: 16px 0;
    }
    .card {
      background: var(--bg);
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      padding: 16px 18px;
    }
    .card h3 {
      font-family: 'Outfit', sans-serif;
      font-size: 15px;
      margin: 0 0 6px;
      color: #0f172a;
    }
    .card p, .card li {
      font-size: 13.5px;
      color: #475569;
    }
    .card ul { margin: 6px 0 0; padding-left: 18px; }
    .card li { margin-bottom: 4px; }
    .callout {
      background: #eff6ff;
      border-left: 4px solid #0284c7;
      border-radius: 0 10px 10px 0;
      padding: 14px 18px;
      margin: 16px 0;
      font-size: 14px;
      color: #1e293b;
    }
    .callout strong { color: #0369a1; }
    .mono { font-family: 'IBM Plex Mono', monospace; font-weight: 600; }
    .eq-blue { color: #0369a1; }
    .eq-amber { color: #b45309; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 14px;
      font-size: 12.5px;
      border: 1px solid #cbd5e1;
    }
    thead {
      background: #0f172a;
      color: #ffffff;
    }
    th {
      text-align: left;
      padding: 10px 10px;
      font-weight: 700;
      text-transform: uppercase;
      font-size: 11px;
      letter-spacing: 0.05em;
    }
    td {
      padding: 9px 10px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: middle;
    }
    tbody tr:nth-child(even) { background: #f8fafc; }
    td.num { font-family: 'IBM Plex Mono', monospace; font-weight: 700; text-align: center; }
    .badge {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 5px;
      font-size: 10.5px;
      font-weight: 700;
      white-space: nowrap;
    }
    .badge-a { background: #dcfce7; color: #166534; border: 1px solid #86efac; }
    .badge-b { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }
    .shortcuts {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      margin-top: 14px;
    }
    .shortcut-card {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      padding: 10px 12px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 12.5px;
      color: #334155;
    }
    .shortcut-card kbd {
      align-self: flex-start;
      background: #0f172a;
      color: #ffffff;
      font-family: 'IBM Plex Mono', monospace;
      font-size: 11.5px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 5px;
    }
    .footer {
      background: #f1f5f9;
      border-top: 1px solid #cbd5e1;
      padding: 16px 48px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      color: #475569;
    }
    @media print {
      body { background: #ffffff; }
      .page { margin: 0; box-shadow: none; border-radius: 0; max-width: none; }
      .cover { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      thead, .badge, .sec-num, .shortcut-card kbd, .callout {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      h2 { break-after: avoid; }
      .card, .shortcut-card, tr { break-inside: avoid; }
    }
    @media (max-width: 780px) {
      .cover, .content, .footer { padding: 24px 20px; }
      .cover-meta, .grid-3, .grid-2, .shortcuts { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <article class="page">
    <header class="cover">
      <div class="cover-kicker">Guía Ejecutiva de Usuario · Edición Docente</div>
      <h1>Parábola 3D · Deporte y Álgebra</h1>
      <p class="subtitle">
        Manual operativo profesional para la enseñanza visual e interactiva de la función cuadrática cóncava hacia abajo mediante simulación física, análisis cartesiano 2D e integración directa con GeoGebra.
      </p>
      <div class="cover-meta">
        <div class="kpi">
          <div class="val">10 Escenarios</div>
          <div class="lbl">Grupos A (c = 0) y B (c &gt; 0)</div>
        </div>
        <div class="kpi">
          <div class="val">Enteros Exactos</div>
          <div class="lbl">Parámetros y raíces limpias</div>
        </div>
        <div class="kpi">
          <div class="val">Vista Dual</div>
          <div class="lbl">3D · Plano 2D · Gráfica 2D</div>
        </div>
        <div class="kpi">
          <div class="val">GeoGebra (.ggb)</div>
          <div class="lbl">Sincronizado con puntos fijados</div>
        </div>
      </div>
    </header>

    <div class="content">
      <h2><span class="sec-num">1</span> Resumen Ejecutivo y Enfoque Didáctico</h2>
      <p>
        <strong>Parábola 3D</strong> conecta la cinemática deportiva con el álgebra cuadrática en tiempo real. Cada movimiento del proyectil obedece estrictamente a la ecuación seleccionada, evitando aproximaciones que generen discrepancias entre la escena 3D, la gráfica 2D y la tabla de valores.
      </p>
      <div class="callout">
        <strong>Equivalencia algebraica simultánea:</strong> El docente puede alternar con un clic entre la <strong>Forma General</strong> (<span class="mono">y = ax² + bx + c</span>, con <span class="mono">a &lt; 0</span>) y la <strong>Forma Canónica</strong> (<span class="mono">y = a(x − h)² + k</span>). Todos los rangos y deslizadores operan con <strong>números enteros</strong> para facilitar el cálculo mental en el pizarrón.
      </div>

      <h2><span class="sec-num">2</span> Arquitectura de la Interfaz (3 Regiones Limpias)</h2>
      <div class="grid-3">
        <div class="card">
          <h3>1. Encabezado Sólido Superior</h3>
          <ul>
            <li>Selector rápido de los <strong>10 deportes</strong> con flechas anterior/siguiente.</li>
            <li>Ecuación activa en formato matemático nítido (clic para alternar General / Canónica).</li>
            <li>Lectura en vivo de coordenada <span class="mono">(x, y)</span> y tiempo <span class="mono">t</span>.</li>
            <li>Controles de <strong>Sonido</strong>, <strong>Contraste Claro/Oscuro</strong>, <strong>Manual</strong> y <strong>Proyectar</strong>.</li>
          </ul>
        </div>
        <div class="card">
          <h3>2. Barra Inferior Flotante</h3>
          <ul>
            <li>Simulación: <strong>Ejecutar / Pausar</strong>, <strong>Paso 1s</strong>, modo <strong>1s/pt</strong> y <strong>Reiniciar</strong>.</li>
            <li>Selector de vistas: <strong>3D</strong>, <strong>Plano 2D</strong>, <strong>Gráfica</strong> y <strong>GeoGebra</strong>.</li>
            <li>4 ángulos predefinidos de cámara (<span class="mono">1 – 4</span>) y acceso al <strong>Panel</strong> lateral.</li>
          </ul>
        </div>
        <div class="card">
          <h3>3. Panel Lateral Translúcido</h3>
          <ul>
            <li><strong>Ecuación:</strong> ajusta <span class="mono">a, b, c</span> o <span class="mono">a, h, k</span> y revisa el discriminante <span class="mono">Δ</span>.</li>
            <li><strong>Elementos:</strong> activa Vértice, Eje de simetría, Raíces, Ordenada, Explorador y Vectores tangentes.</li>
            <li><strong>Tabulación:</strong> deslizador sincronizado que resalta automáticamente la fila activa en la tabla.</li>
          </ul>
        </div>
      </div>

      <h2><span class="sec-num">3</span> Flujos Clave en Clase: Simulación, Gráfica 2D y GeoGebra</h2>
      <div class="grid-2">
        <div class="card">
          <h3>Control segundo a segundo (1s/pt y Paso 1s)</h3>
          <p>
            Activa <strong>1s/pt</strong> para que el proyectil avance 1 unidad horizontal por segundo dejando marcadores luminosos con su coordenada exacta <span class="mono">(x, y)</span>. Con el botón <strong>Paso 1s</strong> (o la tecla <kbd>S</kbd>), la trayectoria avanza exactamente un segundo y se pausa automáticamente en el siguiente punto entero para analizarlo con el grupo.
          </p>
        </div>
        <div class="card">
          <h3>Modo Proyectar (Estilo barra de tareas)</h3>
          <p>
            Al presionar <strong>Proyectar</strong> (tecla <kbd>F</kbd>), la aplicación entra en pantalla completa limpia ocultando el encabezado. La barra inferior se esconde automáticamente como la barra de tareas de Windows: basta acercar el puntero al borde inferior para desplegar todos los controles y el Panel sin salir de la proyección.
          </p>
        </div>
        <div class="card">
          <h3>Gráfica 2D Local y Tabla Ordenada</h3>
          <p>
            Al mover el puntero sobre la gráfica aparece el <strong>punto dinámico azul</strong> mostrando sus coordenadas y pendiente tangente en vivo. Haz <strong>doble clic</strong> (o doble toque) para fijar un punto en la curva: aparecerá ordenado automáticamente de menor a mayor en <span class="mono">x</span> en la tabla de alto contraste de la derecha. Para eliminar un punto fijado equivocado, haz <strong>un clic</strong> directamente sobre él (o usa <em>Limpiar</em>).
          </p>
        </div>
        <div class="card">
          <h3>Transferencia Completa a GeoGebra</h3>
          <p>
            Al abrir <strong>GeoGebra</strong> (desde la barra inferior, el panel o la propia Gráfica 2D), se transfieren automáticamente la parábola <span class="mono">f(x)</span>, el vértice <span class="mono">V</span>, el eje de simetría, las raíces, la ordenada al origen y <strong>todos los puntos <span class="mono">P₁, P₂…</span> que hayas fijado en la gráfica local</strong>. Puedes alternar entre <em>Graficadora</em> y <em>Clásico</em>, abrirlo en GeoGebra Web o pulsar <strong>Descargar .ggb</strong> para abrirlo en GeoGebra de escritorio.
          </p>
        </div>
      </div>

      <h2><span class="sec-num">4</span> Catálogo Maestro de los 10 Escenarios Deportivos</h2>
      <p>
        Los escenarios del <strong>Grupo A</strong> modelan lanzamientos desde el suelo (<span class="mono">c = 0</span>), mientras que los del <strong>Grupo B</strong> incorporan altura inicial (<span class="mono">c &gt; 0</span>) con parámetros y vértices enteros:
      </p>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Grupo</th>
            <th>Escenario Deportivo</th>
            <th>Forma General</th>
            <th>Forma Canónica</th>
            <th>Vértice V(h, k)</th>
            <th>Raíces</th>
          </tr>
        </thead>
        <tbody>
          ${scenarioRowsHtml}
        </tbody>
      </table>

      <h2><span class="sec-num">5</span> Guía Rápida de Atajos de Teclado</h2>
      <div class="shortcuts">
        ${shortcutsHtml}
      </div>
    </div>

    <footer class="footer">
      <span>Parábola 3D · Laboratorio Educativo de Función Cuadrática</span>
      <span>Manual Ejecutivo · ${escapeHtml(dateLabel)}</span>
    </footer>
  </article>
</body>
</html>`;
}

export function downloadExecutiveManualHtml(): void {
  const html = buildExecutiveManualHtml();
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Manual_Ejecutivo_Parabola_3D.html';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Normalizes characters not present in PDF standard WinAnsi Helvetica font.
 */
function pdfText(value: string): string {
  return value
    .replace(/₁/g, '1')
    .replace(/₂/g, '2')
    .replace(/ₙ/g, 'n')
    .replace(/Δ/g, 'Delta')
    .replace(/−/g, '-')
    .replace(/–/g, '-')
    .replace(/—/g, '-')
    .replace(/≈/g, '~')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=');
}

/**
 * Generates and downloads a multi-page executive vector PDF User Manual via jsPDF.
 */
export function downloadExecutiveManualPdf(): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = doc.internal.pageSize.getWidth(); // 210
  const pageH = doc.internal.pageSize.getHeight(); // 297
  const margin = 15;
  const contentW = pageW - margin * 2;
  const rows = getManualScenarioRows();
  const dateLabel = new Date().toLocaleDateString('es-MX', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const drawPageChrome = (pageNum: number, totalPages: number) => {
    if (pageNum > 1) {
      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, pageW, 13, 'F');
      doc.setFillColor(2, 132, 199);
      doc.rect(0, 13, pageW, 0.9, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(226, 232, 240);
      doc.text('PARABOLA 3D · MANUAL EJECUTIVO DE USUARIO', margin, 8.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(148, 163, 184);
      doc.text('Guia Docente e Integracion GeoGebra', pageW - margin, 8.5, { align: 'right' });
    }

    // Footer
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(margin, pageH - 13, pageW - margin, pageH - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      pdfText(`Parábola 3D · Deporte y Álgebra | ${dateLabel}`),
      margin,
      pageH - 7.5,
    );
    doc.setFont('helvetica', 'bold');
    doc.text(`Página ${pageNum} de ${totalPages}`, pageW - margin, pageH - 7.5, {
      align: 'right',
    });
  };

  const drawSectionHeader = (num: string, title: string, y: number): number => {
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(margin, y, 7.5, 7.5, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(56, 189, 248);
    doc.text(num, margin + 3.75, y + 5.2, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfText(title), margin + 10.5, y + 5.4);

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(margin, y + 9.5, pageW - margin, y + 9.5);
    return y + 13.5;
  };

  const drawInfoCard = (
    x: number,
    y: number,
    w: number,
    h: number,
    accentRgb: [number, number, number],
    title: string,
    bullets: string[],
  ) => {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.roundedRect(x, y, w, h, 2.2, 2.2, 'FD');

    doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.rect(x, y + 1.5, 1.4, h - 3, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfText(title), x + 4.5, y + 6.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(51, 65, 85);
    let cy = y + 11.5;
    for (const b of bullets) {
      const lines = doc.splitTextToSize(pdfText(b), w - 8);
      doc.text(lines, x + 4.5, cy);
      cy += lines.length * 3.8 + 1.4;
    }
  };

  // ==================== PAGE 1: COVER + OVERVIEW + ARCHITECTURE ====================
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 66, 'F');
  doc.setFillColor(2, 132, 199);
  doc.rect(0, 66, pageW, 1.8, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(0, 67.8, pageW, 1.1, 'F');

  // Kicker badge
  doc.setFillColor(23, 37, 84);
  doc.setDrawColor(56, 189, 248);
  doc.roundedRect(margin, 11, 68, 6.2, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(56, 189, 248);
  doc.text('GUÍA EJECUTIVA · EDICIÓN DOCENTE', margin + 3, 15.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(255, 255, 255);
  doc.text('Parábola 3D · Deporte y Álgebra', margin, 27);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  const coverSub = doc.splitTextToSize(
    'Manual operativo para la enseñanza interactiva de la función cuadrática cóncava hacia abajo (y = ax² + bx + c) con simulación física 3D, análisis 2D y exportación directa a GeoGebra.',
    contentW,
  );
  doc.text(coverSub, margin, 34);

  // 4 Executive KPI Cards inside cover
  const kpiW = (contentW - 9) / 4;
  const kpis: Array<[string, string]> = [
    ['10 Escenarios', 'Grupos A (c=0) y B (c>0)'],
    ['Enteros Exactos', 'Parámetros y raíces'],
    ['3 Vistas Activas', '3D · Plano 2D · Gráfica'],
    ['GeoGebra (.ggb)', 'Puntos sincronizados'],
  ];
  kpis.forEach(([val, lbl], idx) => {
    const kx = margin + idx * (kpiW + 3);
    doc.setFillColor(30, 41, 59);
    doc.setDrawColor(71, 85, 105);
    doc.roundedRect(kx, 46, kpiW, 14.5, 1.8, 1.8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    doc.text(pdfText(val), kx + 3, 52);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(148, 163, 184);
    doc.text(pdfText(lbl), kx + 3, 57.2);
  });

  let curY = 77;
  curY = drawSectionHeader('1', 'Resumen Ejecutivo y Enfoque Didáctico', curY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const intro = doc.splitTextToSize(
    pdfText(
      'Parábola 3D unifica la trayectoria física 3D, el plano cartesiano 2D y la tabulación algebraica bajo una única ecuación exacta con coeficientes enteros. Cada cambio en los parámetros recalcula al instante el vértice (h, k), el eje de simetría (x = h), las raíces (x₁, x₂) y la ordenada al origen (0, c).',
    ),
    contentW,
  );
  doc.text(intro, margin, curY);
  curY += intro.length * 4.4 + 3;

  // Formula Callout Box
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(2, 132, 199);
  doc.roundedRect(margin, curY, contentW, 17, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(3, 105, 161);
  doc.text('Modelos Algebraicos Equivalentes (a < 0):', margin + 4, curY + 5.8);
  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    'Forma General: y = ax² + bx + c      |      Forma Canónica: y = a(x - h)² + k',
    margin + 4,
    curY + 12.2,
  );
  curY += 23;

  curY = drawSectionHeader('2', 'Arquitectura de la Interfaz en Pantalla', curY);
  const col3W = (contentW - 6) / 3;
  drawInfoCard(margin, curY, col3W, 56, [2, 132, 199], '1. Encabezado Superior', [
    '• Selector de los 10 deportes con flechas.',
    '• Ecuación activa (clic alterna General y Canónica).',
    '• Coordenada en vivo (x, y) y tiempo t.',
    '• Botones de Sonido, Tema, Manual y Proyectar.',
  ]);
  drawInfoCard(
    margin + col3W + 3,
    curY,
    col3W,
    56,
    [79, 70, 229],
    '2. Barra Inferior Flotante',
    [
      '• Simulación: Ejecutar, Paso 1s, 1s/pt y Reiniciar.',
      '• Cambio directo: 3D, Plano 2D, Gráfica y GeoGebra.',
      '• 4 ángulos de cámara 3D (teclas 1-4).',
      '• Botón Panel para abrir parámetros.',
    ],
  );
  drawInfoCard(
    margin + (col3W + 3) * 2,
    curY,
    col3W,
    56,
    [217, 119, 6],
    '3. Panel Lateral Derecho',
    [
      '• Ecuación: deslizadores enteros de a, b, c o h, k.',
      '• Elementos: Vértice, Eje, Raíces, (0, c), Tangentes.',
      '• Tabulación: deslizador sincronizado que resalta la fila activa.',
      '• Fondo translúcido para ver la curva detrás.',
    ],
  );

  // ==================== PAGE 2: WORKFLOWS & SHORTCUTS ====================
  doc.addPage();
  curY = 20;
  curY = drawSectionHeader('3', 'Operación en Aula: Simulación, Gráfica 2D y GeoGebra', curY);

  const col2W = (contentW - 4) / 2;
  drawInfoCard(
    margin,
    curY,
    col2W,
    52,
    [2, 132, 199],
    'Trayectoria Segundo a Segundo (1s/pt y Paso 1s)',
    [
      '1. Activa "1s/pt" para que el proyectil recorra 1 unidad horizontal por segundo, dejando marcadores luminosos (x, y) sobre la curva.',
      '2. Pulsa "Paso 1s" (o tecla S) para avanzar exactamente un segundo y pausar en el siguiente punto entero.',
      '3. Usa "Ejecutar" o Espacio para pausar y reanudar libremente.',
    ],
  );
  drawInfoCard(
    margin + col2W + 4,
    curY,
    col2W,
    52,
    [5, 150, 105],
    'Gráfica 2D Local y Tabla Ordenada',
    [
      '1. Posiciona el puntero sobre la gráfica para activar el punto azul dinámico con su coordenada y pendiente dy/dx.',
      '2. Haz doble clic (o doble toque) para fijar un punto; la tabla derecha lo ordena automáticamente de menor a mayor en x.',
      '3. Haz un clic sobre un punto fijado para eliminarlo, o usa "Limpiar" para borrar todos.',
    ],
  );
  curY += 56;

  drawInfoCard(
    margin,
    curY,
    col2W,
    54,
    [79, 70, 229],
    'Integración Total con GeoGebra (.ggb)',
    [
      '1. Al abrir "GeoGebra" desde la barra, el panel o la Gráfica 2D, se cargan f(x), V(h,k), eje x = h, raíces, (0, c) y el punto móvil P.',
      '2. Todos los puntos P1, P2... que hayas fijado en la Gráfica 2D local se transfieren automáticamente sin recapturar.',
      '3. Alterna entre Graficadora y Clásico, abre en GeoGebra Web o descarga el archivo .ggb para GeoGebra de escritorio.',
    ],
  );
  drawInfoCard(
    margin + col2W + 4,
    curY,
    col2W,
    54,
    [217, 119, 6],
    'Modo Proyectar (Barra Auto-ocultable)',
    [
      '1. Pulsa "Proyectar" (o tecla F) para pantalla completa limpia ideal para cañón o pizarrón interactivo.',
      '2. La barra inferior se oculta sola como la barra de Windows para despejar toda la escena.',
      '3. Lleva el puntero al borde inferior para desplegar la barra y abrir el Panel o cambiar vista sin salir.',
    ],
  );
  curY += 62;

  curY = drawSectionHeader('4', 'Atajos de Teclado para Presentación Ágil', curY);
  const scW = (contentW - 6) / 3;
  KEYBOARD_SHORTCUTS.forEach((sc, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const sx = margin + col * (scW + 3);
    const sy = curY + row * 24;

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(sx, sy, scW, 21, 1.8, 1.8, 'FD');

    doc.setFillColor(15, 23, 42);
    doc.roundedRect(sx + 3, sy + 3, 19, 5.8, 1.2, 1.2, 'F');
    doc.setFont('courier', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(255, 255, 255);
    doc.text(pdfText(sc.key), sx + 12.5, sy + 6.9, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.9);
    doc.setTextColor(51, 65, 85);
    const lines = doc.splitTextToSize(pdfText(sc.action), scW - 6);
    doc.text(lines, sx + 3, sy + 12.6);
  });

  // ==================== PAGE 3: 10 SCENARIOS MASTER CATALOG ====================
  doc.addPage();
  curY = 20;
  curY = drawSectionHeader('5', 'Catálogo Maestro de los 10 Escenarios Deportivos', curY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(51, 65, 85);
  const catIntro = doc.splitTextToSize(
    pdfText(
      'Todos los escenarios arrancan con ecuaciones cuadráticas de coeficientes, vértices y raíces enteras para agilizar la verificación manual en clase. Grupo A inicia en el suelo (c = 0) y Grupo B inicia desde altura positiva (c > 0).',
    ),
    contentW,
  );
  doc.text(catIntro, margin, curY);
  curY += catIntro.length * 4.3 + 4;

  // Table header
  const cols = [
    { label: '#', w: 8 },
    { label: 'Grp', w: 12 },
    { label: 'Escenario Deportivo', w: 46 },
    { label: 'Forma General', w: 34 },
    { label: 'Forma Canónica', w: 38 },
    { label: 'Vértice', w: 20 },
    { label: 'Raíces', w: 22 },
  ];

  doc.setFillColor(15, 23, 42);
  doc.rect(margin, curY, contentW, 8.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(255, 255, 255);
  let cx = margin;
  cols.forEach((c) => {
    doc.text(pdfText(c.label), cx + 2, curY + 5.7);
    cx += c.w;
  });
  curY += 8.5;

  rows.forEach((r, idx) => {
    const rowH = 14.5;
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
    } else {
      doc.setFillColor(255, 255, 255);
    }
    doc.rect(margin, curY, contentW, rowH, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, curY + rowH, margin + contentW, curY + rowH);

    cx = margin;
    // #
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(String(r.number), cx + 3.5, curY + 8.5, { align: 'center' });
    cx += cols[0].w;

    // Group badge
    if (r.group === 'A') {
      doc.setFillColor(220, 252, 231);
      doc.setTextColor(22, 101, 52);
    } else {
      doc.setFillColor(254, 243, 199);
      doc.setTextColor(146, 64, 14);
    }
    doc.roundedRect(cx + 1.5, curY + 4.3, 9, 5.5, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(r.group, cx + 6, curY + 8.1, { align: 'center' });
    cx += cols[1].w;

    // Name
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    const nameLines = doc.splitTextToSize(pdfText(r.name), cols[2].w - 3);
    doc.text(nameLines, cx + 2, curY + (nameLines.length > 1 ? 5.6 : 8.5));
    cx += cols[2].w;

    // General Eq
    doc.setFont('courier', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(3, 105, 161);
    doc.text(pdfText(r.generalEq), cx + 1.5, curY + 8.5);
    cx += cols[3].w;

    // Canonical Eq
    doc.setTextColor(180, 83, 9);
    doc.text(pdfText(r.canonicalEq), cx + 1.5, curY + 8.5);
    cx += cols[4].w;

    // Vertex
    doc.setTextColor(15, 23, 42);
    doc.text(pdfText(r.vertex), cx + 1.5, curY + 8.5);
    cx += cols[5].w;

    // Roots
    doc.setFontSize(7.6);
    doc.setTextColor(5, 150, 105);
    doc.text(pdfText(r.roots), cx + 1.5, curY + 8.5);

    curY += rowH;
  });

  // Pedagogical closing note below table
  curY += 8;
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(148, 163, 184);
  doc.roundedRect(margin, curY, contentW, 24, 2.2, 2.2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(15, 23, 42);
  doc.text('Recomendación Metodológica para el Docente', margin + 4, curY + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(51, 65, 85);
  const recLines = doc.splitTextToSize(
    pdfText(
      'Inicia en Vista 3D con el modo 1s/pt activo para deducir alturas por segundo, pasa a la Gráfica 2D para que los estudiantes fijen puntos clave mediante doble clic y observen la tabla ordenada, y concluye transfiriendo esos mismos puntos a GeoGebra para profundizar en el análisis simbólico.',
    ),
    contentW - 8,
  );
  doc.text(recLines, margin + 4, curY + 12);

  // Add chrome (headers + footers with exact total page count)
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawPageChrome(p, totalPages);
  }

  doc.save('Manual_Ejecutivo_Parabola_3D.pdf');
}
