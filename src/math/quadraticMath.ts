import type {
  CanonicalParams,
  KeyPointRow,
  QuadraticAnalysis,
  QuadraticParams,
  ScenarioId,
} from '../types/quadratic';

export function round2(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Formats integers cleanly without ".00", while keeping up to 2 concise decimals when fractional.
 */
export function fmt2(value: number): string {
  const r = round2(value);
  const nearestInt = Math.round(r);
  if (Math.abs(r - nearestInt) < 0.005) {
    return String(Object.is(nearestInt, -0) ? 0 : nearestInt);
  }
  return String(Number(r.toFixed(2)));
}

function cleanAlgebraNum(value: number): number {
  const nearestInt = Math.round(value);
  if (Math.abs(value - nearestInt) < 1e-6) {
    return Object.is(nearestInt, -0) ? 0 : nearestInt;
  }
  return round2(value);
}

/**
 * Evaluates y = a*x^2 + b*x + c strictly using the algebraic quadratic function.
 */
export function evaluateY(a: number, b: number, c: number, x: number): number {
  return a * x * x + b * x + c;
}

/**
 * Evaluates the geometric tangent slope dy/dx = 2*a*x + b to orient elongated
 * projectiles (javelin, arrow, motorcycle, diver) along the mathematical curve.
 */
export function evaluateSlope(a: number, b: number, x: number): number {
  return 2 * a * x + b;
}

export function generalToCanonical(a: number, b: number, c: number): CanonicalParams {
  const safeA = a >= -0.0001 ? -0.0001 : a;
  const h = -b / (2 * safeA);
  const k = c - (b * b) / (4 * safeA);
  return { a: safeA, h: cleanAlgebraNum(h), k: cleanAlgebraNum(k) };
}

export function canonicalToGeneral(a: number, h: number, k: number): QuadraticParams {
  const safeA = a >= -0.0001 ? -0.0001 : a;
  const b = cleanAlgebraNum(-2 * safeA * h);
  const c = cleanAlgebraNum(safeA * h * h + k);
  return { a: cleanAlgebraNum(safeA), b, c };
}

export function analyzeQuadratic(params: QuadraticParams): QuadraticAnalysis {
  const a = params.a >= -0.0001 ? -0.0001 : params.a;
  const { b, c } = params;
  const { h, k } = generalToCanonical(a, b, c);
  const discriminant = b * b - 4 * a * c;

  let hasRealRoots = false;
  let x1: number | null = null;
  let x2: number | null = null;

  if (discriminant >= 0) {
    hasRealRoots = true;
    const sqrtD = Math.sqrt(discriminant);
    x1 = (-b + sqrtD) / (2 * a);
    x2 = (-b - sqrtD) / (2 * a);
  }

  const xStart = c >= 0 ? 0 : x1 !== null ? Math.max(0, x1) : 0;
  const xEnd = x2 !== null && x2 > xStart ? x2 : Math.max(xStart + 1, 2 * h);

  const keyPoints: KeyPointRow[] = [];

  if (c > 0.02 && x1 !== null) {
    const symX = 2 * h;
    const symY = evaluateY(a, b, c, symX);
    keyPoints.push(
      { label: 'Raíz x₁', x: x1, y: 0, role: 'root1' },
      { label: 'Ordenada (0, c)', x: 0, y: c, role: 'yIntercept' },
      { label: 'Vértice (h, k)', x: h, y: k, role: 'vertex' },
      { label: 'Simétrico (2h, c)', x: symX, y: symY, role: 'symmetric' },
      { label: 'Raíz x₂', x: xEnd, y: 0, role: 'root2' },
    );
  } else {
    const p1x = h * 0.5;
    const p3x = h * 1.5;
    keyPoints.push(
      { label: 'Origen (0, c)', x: 0, y: c, role: 'yIntercept' },
      { label: 'Subida (h/2)', x: p1x, y: evaluateY(a, b, c, p1x), role: 'sample' },
      { label: 'Vértice (h, k)', x: h, y: k, role: 'vertex' },
      { label: 'Bajada (3h/2)', x: p3x, y: evaluateY(a, b, c, p3x), role: 'sample' },
      { label: 'Raíz x₂', x: xEnd, y: 0, role: 'root2' },
    );
  }

  return {
    a,
    b,
    c,
    h,
    k,
    discriminant,
    hasRealRoots,
    x1,
    x2,
    xStart,
    xEnd,
    keyPoints,
  };
}

export function formatGeneralEquation(a: number, b: number, c: number): string {
  const aR = round2(a);
  const aStr = aR === -1 ? '−x²' : aR === 1 ? 'x²' : `${fmt2(aR)}x²`;
  const bR = round2(b);
  const cR = round2(c);
  const bAbs = Math.abs(bR);
  const cAbs = Math.abs(cR);
  const bSign = bR >= 0 ? '+' : '−';
  const cSign = cR >= 0 ? '+' : '−';
  const bPart = bAbs === 0 ? '' : bAbs === 1 ? ` ${bSign} x` : ` ${bSign} ${fmt2(bAbs)}x`;
  const cPart = cAbs === 0 ? '' : ` ${cSign} ${fmt2(cAbs)}`;
  return `y = ${aStr}${bPart}${cPart}`;
}

export function formatCanonicalEquation(a: number, h: number, k: number): string {
  const aR = round2(a);
  const aStr = aR === -1 ? '−' : aR === 1 ? '' : fmt2(aR);
  const hR = round2(h);
  const kR = round2(k);
  const hInside = hR === 0 ? 'x²' : hR > 0 ? `(x − ${fmt2(hR)})²` : `(x + ${fmt2(Math.abs(hR))})²`;
  const kPart = kR === 0 ? '' : kR > 0 ? ` + ${fmt2(kR)}` : ` − ${fmt2(Math.abs(kR))}`;
  return `y = ${aStr}${hInside}${kPart}`;
}

export interface GoalOutcome {
  success: boolean;
  banner: string;
  /** Optional math x coordinate where the projectile visually impacts an elevated target (e.g. archery) */
  stopAtX?: number;
  /** World-meter X coordinate where mid-flight or landing celebration should burst */
  celebrateX: number;
  celebrateY: number;
}

export function evaluateGoalOutcome(
  scenarioId: ScenarioId,
  analysis: QuadraticAnalysis,
  worldScale: { x: number; y: number } = { x: 1, y: 1 },
): GoalOutcome {
  const { a, b, c, xEnd } = analysis;
  const sx = worldScale.x;
  const sy = worldScale.y;

  switch (scenarioId) {
    case 'soccer_freekick': {
      const yWallWorld = evaluateY(a, b, c, 9.15 / sx) * sy;
      const yGoalWorld = evaluateY(a, b, c, 21 / sx) * sy;
      const success = yWallWorld > 1.78 && yGoalWorld > 0.05 && yGoalWorld < 2.44;
      return {
        success,
        banner: success ? '¡GOLAZO! Superó la barrera y entró al arco' : 'Intenta ajustar a y b para anotar en el arco',
        celebrateX: 21.3,
        celebrateY: Math.max(0.4, Math.min(2.2, yGoalWorld)),
      };
    }
    case 'long_jump': {
      const xEndWorld = xEnd * sx;
      const success = xEndWorld >= 1.5 && xEndWorld <= 10.4;
      return {
        success,
        banner: success ? `¡SALTO VÁLIDO! Marca en x₂ = ${fmt2(xEnd)}` : 'Ajusta la curva para caer en la fosa de arena',
        celebrateX: xEndWorld,
        celebrateY: 0.4,
      };
    }
    case 'golf_drive': {
      const xEndWorld = xEnd * sx;
      const success = Math.abs(xEndWorld - 40) <= 5.5;
      return {
        success,
        banner: success ? '¡EN EL GREEN! Golpe directo hacia la bandera' : `Cayó en x₂ = ${fmt2(xEnd)} (bandera en x = 10)`,
        celebrateX: xEndWorld,
        celebrateY: 0.5,
      };
    }
    case 'motocross_fmx': {
      const xEndWorld = xEnd * sx;
      const success = xEndWorld >= 18.8 && xEndWorld <= 29.0;
      return {
        success,
        banner: success ? '¡ATERRIZAJE PERFECTO! Salto FMX completado sin daños' : 'Ajusta la parábola para aterrizar en la rampa receptora',
        celebrateX: Math.min(26, Math.max(20, xEndWorld)),
        celebrateY: 0.6,
      };
    }
    case 'american_football': {
      const xPostMath = 28 / sx;
      const yPostWorld = evaluateY(a, b, c, xPostMath) * sy;
      const success = yPostWorld >= 3.05;
      return {
        success,
        banner: success ? '¡ES BUENO! Gol de campo por encima del travesaño' : 'Ajusta la altura de la parábola para superar el travesaño',
        celebrateX: 28,
        celebrateY: Math.max(3.2, yPostWorld),
      };
    }
    case 'shot_put': {
      const xEndWorld = xEnd * sx;
      const success = xEndWorld >= 6;
      return {
        success,
        banner: success ? `¡IMPULSO EXITOSO! Alcance x₂ = ${fmt2(xEnd)}` : 'Aumenta b para proyectar la bala más lejos',
        celebrateX: xEndWorld,
        celebrateY: 0.4,
      };
    }
    case 'javelin_throw': {
      const xEndWorld = xEnd * sx;
      const success = xEndWorld >= 14;
      return {
        success,
        banner: success ? `¡JABALINA CLAVADA! Alcance x₂ = ${fmt2(xEnd)}` : 'Ajusta b para lograr mayor alcance en el sector',
        celebrateX: xEndWorld,
        celebrateY: 0.6,
      };
    }
    case 'basketball_3pt': {
      const xHoopMath = 6.75 / sx;
      const yHoopWorld = evaluateY(a, b, c, xHoopMath) * sy;
      const success = Math.abs(yHoopWorld - 3.05) <= 0.48;
      return {
        success,
        banner: success ? '¡TRIPLE LIMPIO! El balón entró directo al aro' : 'Ajusta la parábola para hacer pasar el balón por el aro',
        celebrateX: 6.75,
        celebrateY: 3.05,
      };
    }
    case 'platform_dive': {
      const xEndWorld = xEnd * sx;
      const success = xEndWorld >= 0.6 && xEndWorld <= 14.5;
      return {
        success,
        banner: success ? '¡CLAVADO DE 10! Entrada limpia a la alberca' : 'Ajusta la trayectoria para caer dentro de la alberca',
        celebrateX: xEndWorld,
        celebrateY: 0.5,
      };
    }
    case 'archery': {
      const xTargetMath = 25 / sx;
      const yTargetMath = evaluateY(a, b, c, xTargetMath);
      const yTargetWorld = yTargetMath * sy;
      const hit = Math.abs(yTargetWorld - 1.5) <= 0.95;
      return {
        success: hit,
        banner: hit
          ? `¡EN LA DIANA! Impacto en (${fmt2(xTargetMath)}, ${fmt2(yTargetMath)})`
          : `Ajusta a, b o c para impactar el centro en (${fmt2(xTargetMath)}, ${fmt2(1.5 / sy)})`,
        stopAtX: hit ? xTargetMath : undefined,
        celebrateX: hit ? 25.0 : xEnd * sx,
        celebrateY: hit ? yTargetWorld : 0.4,
      };
    }
  }
}
