import { evaluateY, fmt2 } from '../math/quadraticMath';
import type { QuadraticAnalysis, ScenarioPreset } from '../types/quadratic';

function num(v: number): string {
  const rounded = Math.round(v * 10000) / 10000;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

/**
 * Formats a clean GeoGebra expression string for f(x) = a*x^2 + b*x + c.
 */
export function buildGeoGebraFunctionExp(analysis: QuadraticAnalysis): string {
  const { a, b, c } = analysis;
  const parts: string[] = [`${num(a)}*x^2`];
  if (Math.abs(b) > 1e-6) {
    parts.push(b >= 0 ? `+ ${num(b)}*x` : `- ${num(Math.abs(b))}*x`);
  }
  if (Math.abs(c) > 1e-6) {
    parts.push(c >= 0 ? `+ ${num(c)}` : `- ${num(Math.abs(c))}`);
  }
  return `f(x) = ${parts.join(' ')}`;
}

/**
 * Computes comfortable Cartesian viewport bounds around the parabola and any user-pinned points.
 */
export function getGeoGebraBounds(
  analysis: QuadraticAnalysis,
  scenario: ScenarioPreset,
  pinnedXs: number[] = [],
): { xmin: number; xmax: number; ymin: number; ymax: number } {
  const minPinnedX = pinnedXs.length > 0 ? Math.min(...pinnedXs) : 0;
  const maxPinnedX = pinnedXs.length > 0 ? Math.max(...pinnedXs) : 0;
  const minPinnedY =
    pinnedXs.length > 0
      ? Math.min(...pinnedXs.map((px) => evaluateY(analysis.a, analysis.b, analysis.c, px)))
      : 0;
  const maxPinnedY =
    pinnedXs.length > 0
      ? Math.max(...pinnedXs.map((px) => evaluateY(analysis.a, analysis.b, analysis.c, px)))
      : 0;

  const minRoot = Math.min(
    analysis.x1 !== null ? Math.floor(analysis.x1) : 0,
    Math.floor(minPinnedX),
    0,
  );
  const maxRoot = Math.max(
    scenario.defaultBounds.xMax,
    Math.ceil(analysis.xEnd),
    Math.ceil(maxPinnedX),
  );
  const xSpan = Math.max(6, maxRoot - minRoot);
  const padX = Math.max(2, Math.ceil(xSpan * 0.14));
  const maxH = Math.max(scenario.defaultBounds.yMax, Math.ceil(analysis.k), Math.ceil(maxPinnedY));
  const padY = Math.max(2, Math.ceil(maxH * 0.22));
  const minY = Math.min(-Math.max(2, Math.ceil(maxH * 0.18)), Math.floor(minPinnedY) - 2);
  return {
    xmin: minRoot - padX,
    xmax: maxRoot + padX,
    ymin: minY,
    ymax: maxH + padY,
  };
}

function setColorCmd(label: string, r: number, g: number, b: number): string {
  const rn = (r / 255).toFixed(3);
  const gn = (g / 255).toFixed(3);
  const bn = (b / 255).toFixed(3);
  return `SetColor(${label}, ${rn}, ${gn}, ${bn})`;
}

/**
 * Commands to construct the parabola, vertex, symmetry axis, roots, y-intercept,
 * explorer point P, and all user-pinned points P_1..P_n in GeoGebra.
 */
export function buildGeoGebraCommands(
  analysis: QuadraticAnalysis,
  explorerX: number,
  pinnedXs: number[] = [],
): string[] {
  const cmds: string[] = [];
  const { a, b, c, h, k, x1, xEnd } = analysis;

  cmds.push(buildGeoGebraFunctionExp(analysis));
  cmds.push(setColorCmd('f', 2, 132, 199));
  cmds.push('SetLineThickness(f, 7)');
  cmds.push('SetVisibleInView(f, 1, true)');

  // Vertex V
  cmds.push(`V = (${num(h)}, ${num(k)})`);
  cmds.push(setColorCmd('V', 217, 119, 6));
  cmds.push('SetPointSize(V, 6)');
  cmds.push('SetLabelMode(V, 1)');
  cmds.push('ShowLabel(V, true)');

  // Symmetry axis x = h
  cmds.push(`eje: x = ${num(h)}`);
  cmds.push(setColorCmd('eje', 147, 51, 234));
  cmds.push('SetLineStyle(eje, 1)');
  cmds.push('SetLineThickness(eje, 3)');

  // Roots
  if (x1 !== null) {
    cmds.push(`R_1 = (${num(x1)}, 0)`);
    cmds.push(setColorCmd('R_1', 16, 185, 129));
    cmds.push('SetPointSize(R_1, 5)');
    cmds.push('SetLabelMode(R_1, 1)');
  }
  cmds.push(`R_2 = (${num(xEnd)}, 0)`);
  cmds.push(setColorCmd('R_2', 5, 150, 105));
  cmds.push('SetPointSize(R_2, 5)');
  cmds.push('SetLabelMode(R_2, 1)');

  // Y-intercept (0, c) when distinct from x1
  if (x1 === null || Math.abs(x1) > 0.03 || Math.abs(c) > 0.03) {
    cmds.push(`C = (0, ${num(c)})`);
    cmds.push(setColorCmd('C', 225, 29, 72));
    cmds.push('SetPointSize(C, 5)');
    cmds.push('SetLabelMode(C, 1)');
  }

  // All user-pinned points from the local 2D Graph (sorted ascending in x)
  const sortedPinned = [...pinnedXs].sort((p, q) => p - q);
  sortedPinned.forEach((px, idx) => {
    const py = evaluateY(a, b, c, px);
    const label = `P_${idx + 1}`;
    cmds.push(`${label} = (${num(px)}, ${num(py)})`);
    cmds.push(setColorCmd(label, 79, 70, 229));
    cmds.push(`SetPointSize(${label}, 6)`);
    cmds.push(`SetLabelMode(${label}, 1)`);
    cmds.push(`ShowLabel(${label}, true)`);
  });

  // Draggable point P constrained to curve f
  const safeX = Number.isFinite(explorerX) ? explorerX : h;
  cmds.push('P = Point(f)');
  cmds.push(`SetCoords(P, ${num(safeX)}, ${num(evaluateY(a, b, c, safeX))})`);
  cmds.push(setColorCmd('P', 6, 182, 212));
  cmds.push('SetPointSize(P, 6)');
  cmds.push('SetLabelMode(P, 1)');

  return cmds;
}

/**
 * Generates a direct GeoGebra Classic Web URL with the parabola, key points, and pinned points preloaded.
 */
export function buildGeoGebraWebUrl(
  analysis: QuadraticAnalysis,
  explorerX: number,
  pinnedXs: number[] = [],
): string {
  const { a, b, c, h, k, x1, xEnd } = analysis;
  const parts: string[] = [
    buildGeoGebraFunctionExp(analysis),
    `V=(${num(h)},${num(k)})`,
    `x=${num(h)}`,
    `R_2=(${num(xEnd)},0)`,
  ];
  if (x1 !== null) {
    parts.push(`R_1=(${num(x1)},0)`);
  }
  if (x1 === null || Math.abs(x1) > 0.03 || Math.abs(c) > 0.03) {
    parts.push(`C=(0,${num(c)})`);
  }
  const sortedPinned = [...pinnedXs].sort((p, q) => p - q);
  sortedPinned.forEach((px, idx) => {
    const py = evaluateY(a, b, c, px);
    parts.push(`P_${idx + 1}=(${num(px)},${num(py)})`);
  });

  const safeX = Number.isFinite(explorerX) ? explorerX : h;
  parts.push(`P=(${num(safeX)},${num(evaluateY(a, b, c, safeX))})`);

  return `https://www.geogebra.org/classic?command=${encodeURIComponent(parts.join(';'))}`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Builds valid GeoGebra 5.0 XML describing the active parabola, elements, and all user-pinned points.
 */
export function buildGeoGebraXml(
  scenario: ScenarioPreset,
  analysis: QuadraticAnalysis,
  explorerX: number,
  pinnedXs: number[] = [],
): string {
  const { a, b, c, h, k, x1, xEnd } = analysis;
  const bounds = getGeoGebraBounds(analysis, scenario, pinnedXs);
  const scale = Math.max(18, Math.min(72, Math.round(760 / Math.max(6, bounds.xmax - bounds.xmin))));
  const xZero = Math.round(-bounds.xmin * scale);
  const yZero = Math.round(bounds.ymax * scale);

  const fnExp = buildGeoGebraFunctionExp(analysis);
  const safeX = Number.isFinite(explorerX) ? explorerX : h;
  const py = evaluateY(a, b, c, safeX);

  const root1Block =
    x1 !== null
      ? `
    <expression label="R_1" exp="(${num(x1)}, 0)" type="point"/>
    <element type="point" label="R_1">
      <show object="true" label="true"/>
      <objColor r="16" g="185" b="129" alpha="0.0"/>
      <layer val="0"/>
      <labelMode val="1"/>
      <coords x="${num(x1)}" y="0" z="1.0"/>
      <pointSize val="5"/>
      <pointStyle val="0"/>
    </element>`
      : '';

  const yIntBlock =
    x1 === null || Math.abs(x1) > 0.03 || Math.abs(c) > 0.03
      ? `
    <expression label="C" exp="(0, ${num(c)})" type="point"/>
    <element type="point" label="C">
      <show object="true" label="true"/>
      <objColor r="225" g="29" b="72" alpha="0.0"/>
      <layer val="0"/>
      <labelMode val="1"/>
      <coords x="0" y="${num(c)}" z="1.0"/>
      <pointSize val="5"/>
      <pointStyle val="0"/>
    </element>`
      : '';

  const sortedPinned = [...pinnedXs].sort((p, q) => p - q);
  const pinnedBlocks = sortedPinned
    .map((px, idx) => {
      const pValY = evaluateY(a, b, c, px);
      const label = `P_${idx + 1}`;
      return `
    <expression label="${label}" exp="(${num(px)}, ${num(pValY)})" type="point"/>
    <element type="point" label="${label}">
      <show object="true" label="true"/>
      <objColor r="79" g="70" b="229" alpha="0.0"/>
      <layer val="0"/>
      <labelMode val="1"/>
      <coords x="${num(px)}" y="${num(pValY)}" z="1.0"/>
      <pointSize val="6"/>
      <pointStyle val="0"/>
    </element>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="utf-8"?>
<geogebra format="5.0" version="5.0.790.0" app="classic" platform="w">
  <gui>
    <show algebraView="true" euclidianView="true" spreadsheetView="false"/>
    <font size="14"/>
  </gui>
  <euclidianView>
    <size width="960" height="620"/>
    <coordSystem xZero="${xZero}" yZero="${yZero}" scale="${scale}" yscale="${scale}"/>
    <evSettings axes="true" grid="true" gridIsBold="false" pointCapturing="3" rightAngleStyle="1" checkboxSize="26" gridType="0"/>
    <bgColor r="255" g="255" b="255"/>
    <axesColor r="15" g="23" b="42"/>
    <gridColor r="203" g="213" b="225"/>
  </euclidianView>
  <construction title="${escapeXml(scenario.name)} (${fmt2(a)}x²)" author="Parábola 3D" date="">
    <expression label="f" exp="${escapeXml(fnExp)}" type="function"/>
    <element type="function" label="f">
      <show object="true" label="true" locx="0" locy="0"/>
      <objColor r="2" g="132" b="199" alpha="0.0"/>
      <layer val="0"/>
      <labelMode val="0"/>
      <lineStyle thickness="7" type="0" typeHidden="1"/>
    </element>
    <expression label="eje" exp="x = ${num(h)}" type="line"/>
    <element type="line" label="eje">
      <show object="true" label="true"/>
      <objColor r="147" g="51" b="234" alpha="0.0"/>
      <layer val="0"/>
      <labelMode val="0"/>
      <coords x="1.0" y="0.0" z="${num(-h)}"/>
      <lineStyle thickness="3" type="10" typeHidden="1"/>
    </element>
    <expression label="V" exp="(${num(h)}, ${num(k)})" type="point"/>
    <element type="point" label="V">
      <show object="true" label="true"/>
      <objColor r="217" g="119" b="6" alpha="0.0"/>
      <layer val="0"/>
      <labelMode val="1"/>
      <coords x="${num(h)}" y="${num(k)}" z="1.0"/>
      <pointSize val="6"/>
      <pointStyle val="0"/>
    </element>${root1Block}
    <expression label="R_2" exp="(${num(xEnd)}, 0)" type="point"/>
    <element type="point" label="R_2">
      <show object="true" label="true"/>
      <objColor r="5" g="150" b="105" alpha="0.0"/>
      <layer val="0"/>
      <labelMode val="1"/>
      <coords x="${num(xEnd)}" y="0" z="1.0"/>
      <pointSize val="5"/>
      <pointStyle val="0"/>
    </element>${yIntBlock}${pinnedBlocks}
    <command name="Point">
      <input a0="f"/>
      <output a0="P"/>
    </command>
    <element type="point" label="P">
      <show object="true" label="true"/>
      <objColor r="6" g="182" b="212" alpha="0.0"/>
      <layer val="0"/>
      <labelMode val="1"/>
      <coords x="${num(safeX)}" y="${num(py)}" z="1.0"/>
      <pointSize val="6"/>
      <pointStyle val="0"/>
    </element>
  </construction>
</geogebra>
`;
}

// Precomputed CRC32 table for zero-dependency store-mode ZIP creation (.ggb)
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildStoreZip(entries: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    const lh = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(lh);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x5421, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    new Uint8Array(lh, 30).set(nameBytes);

    localParts.push(new Uint8Array(lh), data);

    const ch = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(ch);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    new Uint8Array(ch, 46).set(nameBytes);

    centralParts.push(new Uint8Array(ch));
    offset += 30 + nameBytes.length + data.length;
  }

  const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + 22;
  const result = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of localParts) {
    result.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    result.set(part, cursor);
    cursor += part.length;
  }
  result.set(new Uint8Array(eocd), cursor);
  return result;
}

export function triggerGgbDownload(bytes: Uint8Array, filenameBase: string): void {
  const safeName = filenameBase
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/vnd.geogebra.file' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName || 'parabola'}.ggb`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadFallbackGgbFile(
  scenario: ScenarioPreset,
  analysis: QuadraticAnalysis,
  explorerX: number,
  pinnedXs: number[] = [],
): void {
  const xml = buildGeoGebraXml(scenario, analysis, explorerX, pinnedXs);
  const encoder = new TextEncoder();
  const zipBytes = buildStoreZip([
    { name: 'geogebra.xml', data: encoder.encode(xml) },
  ]);
  triggerGgbDownload(zipBytes, `parabola_${scenario.id}`);
}

export function downloadBase64GgbFile(base64: string, filenameBase: string): void {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  triggerGgbDownload(bytes, filenameBase);
}
