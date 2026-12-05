import { createRng } from '../utils/prng';

// 論理ピクセル解像度（9:16 縦長固定）
export const LOGICAL_WIDTH = 180;
export const LOGICAL_HEIGHT = 320;

// 惑星円弧のジオメトリ定数（画面下部 1/3 付近）
export const PLANET_CENTER_X = 90;
export const PLANET_CENTER_Y = 495;
export const PLANET_RADIUS = 270;

// 固定ランドマークの水平座標
export const TANK_X = 36;
export const CANNON_X = 90;
export const SHIP_X = 146;
export const HOLO_X = 146;
export const HOLO_Y = 191;

// 左側・地表上空のエネルギーカウンタ座標（SKILL.md §7 / §8 準拠）
export const COUNTER_LEFT_X = 8;
export const COUNTER_Y = 188;

// 中央大型タイマーの基準座標（ポモドーロ主機能UI）
export const TIMER_CENTER_X = 90;
export const TIMER_CENTER_Y = 144;

/**
 * 指定X座標における惑星地表のY座標を返す（整数ピクセル）
 */
export function getSurfaceY(x: number): number {
  const dx = x - PLANET_CENTER_X;
  const under = PLANET_RADIUS * PLANET_RADIUS - dx * dx;
  if (under <= 0) return LOGICAL_HEIGHT - 1;
  return Math.round(PLANET_CENTER_Y - Math.sqrt(under));
}

export interface DotStar {
  x: number;
  y: number;
  color: string;
}

export interface CrossStar {
  x: number;
  y: number;
  period: number;
  phase: number;
}

export interface CraterData {
  x: number;
  y: number;
  rx: number;
  ry: number;
  keepBarren: boolean;
}

export interface GreenPatch {
  x: number;
  y: number;
  rx: number;
  ry: number;
  threshold: number;
}

export interface DistantPlanetSpec {
  cx: number;
  cy: number;
  radius: number;
  bandOffset: number;
  bandThickness: number;
  ringTilt: number;
}

export interface PlanetSurfaceData {
  dotStars: DotStar[];
  crossStars: CrossStar[];
  craters: CraterData[];
  greenPatches: GreenPatch[];
  distantPlanet: DistantPlanetSpec;
}

/**
 * 惑星シードから宇宙背景・遠景惑星・クレーター・緑化パッチを決定論的に生成する
 */
export function buildPlanetSurfaceData(seed: number): PlanetSurfaceData {
  const rng = createRng(seed);

  // ドット星（上部〜軌道域、SKILL.md §4.1 実測トークンのみ使用）
  const starColors = ['#F8FFFF', '#BAFFFD', '#FFE285', '#45767A'];
  const dotStars: DotStar[] = [];
  for (let i = 0; i < 48; i++) {
    const x = Math.floor(rng() * LOGICAL_WIDTH);
    const y = 6 + Math.floor(rng() * 212);
    if (y >= getSurfaceY(x) - 4) continue;
    dotStars.push({
      x,
      y,
      color: starColors[Math.floor(rng() * starColors.length)],
    });
  }

  // 明滅する十字星（ドット <-> 十字グローを不規則にトグル）
  const crossStars: CrossStar[] = [];
  for (let i = 0; i < 10; i++) {
    const x = 10 + Math.floor(rng() * (LOGICAL_WIDTH - 20));
    const y = 16 + Math.floor(rng() * 175);
    if (y >= getSurfaceY(x) - 10) continue;
    crossStars.push({
      x,
      y,
      period: 3.2 + rng() * 3.8,
      phase: rng() * 10,
    });
  }

  // クレーター（ランドマーク直下を避けて配置、一部は100%でも岩肌として残す）
  const craters: CraterData[] = [];
  const candidateXs = [14, 58, 72, 110, 125, 166];
  for (let i = 0; i < candidateXs.length; i++) {
    const x = candidateXs[i] + Math.floor((rng() - 0.5) * 6);
    const sy = getSurfaceY(x);
    const depth = 8 + Math.floor(rng() * 44);
    craters.push({
      x,
      y: Math.min(LOGICAL_HEIGHT - 8, sy + depth),
      rx: 5 + Math.floor(rng() * 6),
      ry: 2 + Math.floor(rng() * 3),
      keepBarren: i % 3 === 0,
    });
  }

  // 有機的なパッチ状緑化マップ（threshold 0..95）
  const greenPatches: GreenPatch[] = [];
  for (let i = 0; i < 78; i++) {
    const x = Math.floor(rng() * LOGICAL_WIDTH);
    const sy = getSurfaceY(x);
    const y = sy + Math.floor(rng() * (LOGICAL_HEIGHT - sy));
    greenPatches.push({
      x,
      y,
      rx: 7 + Math.floor(rng() * 13),
      ry: 5 + Math.floor(rng() * 9),
      threshold: Math.floor((i / 78) * 96),
    });
  }

  // 遠景惑星（画面中央上部、中央タイマー y=131..157 と重ならない位置へ調整）
  const distantPlanet: DistantPlanetSpec = {
    cx: 90 + Math.floor((rng() - 0.5) * 16),
    cy: 74 + Math.floor((rng() - 0.5) * 10),
    radius: 30 + Math.floor(rng() * 7),
    bandOffset: Math.floor((rng() - 0.5) * 10),
    bandThickness: 6 + Math.floor(rng() * 6),
    ringTilt: 0.24 + rng() * 0.1,
  };

  return {
    dotStars,
    crossStars,
    craters,
    greenPatches,
    distantPlanet,
  };
}
