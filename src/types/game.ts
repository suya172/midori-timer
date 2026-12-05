// ポモドーロと惑星生態系の型定義

export type PomodoroPhase = 'focus' | 'break';

export type TimerStatus = 'idle' | 'running' | 'paused';

export type PlanetBiomeId =
  | 'lunar-ash'
  | 'ochre-dune'
  | 'glacial-slate'
  | 'amethyst-dust'
  | 'rust-canyon'
  | 'obsidian-moss';

// 惑星ごとの可変カラーパレット定義
export interface PlanetPalette {
  id: PlanetBiomeId;
  label: string;
  barrenHighlight: string;
  barrenMid: string;
  barrenShadow: string;
  barrenDeep: string;
  barrenRim: string;
  distantBase: string;
  distantShade: string;
  distantBand: string;
  distantRim: string;
  hasRing: boolean;
  ringColor: string;
  nebulaTint: string;
}

export type SurfaceObjectKind = 'sprout' | 'tree' | 'light' | 'alien';

// 地表に配置される生態系・照明オブジェクト（論理座標 180x320）
export interface SurfaceObject {
  id: string;
  kind: SurfaceObjectKind;
  x: number;
  y: number;
  variant: number;
  phaseOffset: number;
  baseX: number;
}

// 地表に落下してタップ回収を待つエネルギー粒子
export interface FallenDot {
  id: string;
  x: number;
  y: number;
  hue: 'cyan' | 'sprout' | 'warm';
  phase: number;
}

// 現在の惑星状態
export interface PlanetState {
  seed: number;
  name: string;
  biomeId: PlanetBiomeId;
  greeningPercent: number;
  objects: SurfaceObject[];
  fallenDots: FallenDot[];
  completedAt?: number;
}

// 開拓済み星図の記録
export interface DiscoveredPlanet {
  seed: number;
  name: string;
  biomeId: PlanetBiomeId;
  greeningPercent: number;
  discoveredAt: number;
  completedAt?: number;
  isNew: boolean;
}

// アプリ設定
export interface AppSettings {
  focusMinutes: number;
  breakMinutes: number;
  volume: number;
  ambientEnabled: boolean;
  wakeLockEnabled: boolean;
  fastTestMode: boolean;
}

// localStorage 永続化データ
export interface PersistedState {
  version: 1;
  currentPlanet: PlanetState;
  discoveredPlanets: DiscoveredPlanet[];
  totalFocusSeconds: number;
  settings: AppSettings;
}
