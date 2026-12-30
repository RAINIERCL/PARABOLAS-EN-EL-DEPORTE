export type ScenarioId =
  | 'soccer_freekick'
  | 'long_jump'
  | 'golf_drive'
  | 'motocross_fmx'
  | 'american_football'
  | 'shot_put'
  | 'javelin_throw'
  | 'basketball_3pt'
  | 'platform_dive'
  | 'archery';

export type ScenarioGroup = 'A' | 'B';

export type AlgebraicMode = 'general' | 'canonical';

export interface QuadraticParams {
  a: number;
  b: number;
  c: number;
}

export interface CanonicalParams {
  a: number;
  h: number;
  k: number;
}

export interface SliderRange {
  min: number;
  max: number;
  step: number;
}

export interface ScenarioRanges {
  a: SliderRange;
  b: SliderRange;
  c: SliderRange;
  h: SliderRange;
  k: SliderRange;
}

export interface ScenarioPreset {
  id: ScenarioId;
  number: number;
  group: ScenarioGroup;
  name: string;
  shortName: string;
  objectLabel: string;
  pedagogicalTip: string;
  initialParams: QuadraticParams;
  ranges: ScenarioRanges;
  /** Target landmark distance in math units (world distance = targetDistance * worldScale.x) */
  targetDistance: number;
  /** Scale mapping mathematical (x, y) units to realistic 3D stadium meters */
  worldScale: {
    x: number;
    y: number;
  };
  /** Recommended Cartesian axis span in math units */
  defaultBounds: {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    gridStep: number;
  };
}

export type CameraPreset = 1 | 2 | 3 | 4;

export interface AnalysisToggles {
  vertex: boolean;
  symmetryAxis: boolean;
  roots: boolean;
  yIntercept: boolean;
  explorer: boolean;
  tangentVectors: boolean;
}

export interface KeyPointRow {
  label: string;
  x: number;
  y: number;
  role: 'root1' | 'yIntercept' | 'sample' | 'vertex' | 'symmetric' | 'root2';
}

export interface QuadraticAnalysis {
  a: number;
  b: number;
  c: number;
  h: number;
  k: number;
  discriminant: number;
  hasRealRoots: boolean;
  x1: number | null;
  x2: number | null;
  /** Start x for object trajectory (0 when c >= 0, or max(0, x1) if c < 0 and x1 != null) */
  xStart: number;
  /** End x on ground y = 0 */
  xEnd: number;
  keyPoints: KeyPointRow[];
}
