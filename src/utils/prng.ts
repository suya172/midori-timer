import { BIOME_IDS } from '../constants/palette';
import type { PlanetBiomeId, PlanetState } from '../types/game';

/**
 * Mulberry32 シード付き疑似乱数生成器
 */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 新しい惑星シードを生成する（1000〜999999）
 */
export function generatePlanetSeed(): number {
  return 1000 + Math.floor(Math.random() * 999000);
}

const NAME_PREFIXES = ['A', 'C', 'E', 'G', 'K', 'L', 'M', 'N', 'R', 'S', 'T', 'V'];
const NAME_SUFFIXES = [
  'AURA',
  'VERDE',
  'LUMEN',
  'FLORA',
  'TERRA',
  'NOVA',
  'SYLVA',
  'ORBIS',
  'SOLIS',
  'MIRA',
];

/**
 * シードから惑星状態を生成する
 */
export function createPlanetState(seed: number, forceBiomeId?: PlanetBiomeId): PlanetState {
  const rng = createRng(seed);
  const biomeId = forceBiomeId ?? BIOME_IDS[Math.floor(rng() * BIOME_IDS.length)];
  const prefix = NAME_PREFIXES[Math.floor(rng() * NAME_PREFIXES.length)];
  const num = 100 + Math.floor(rng() * 899);
  const suffix = NAME_SUFFIXES[Math.floor(rng() * NAME_SUFFIXES.length)];

  return {
    seed,
    name: `${prefix}-${num} ${suffix}`,
    biomeId,
    greeningPercent: 0,
    objects: [],
    fallenDots: [],
  };
}

/**
 * 前回と異なるバイオームを優先して次惑星を生成する
 */
export function createNextPlanetState(previousBiomeId: PlanetBiomeId): PlanetState {
  const seed = generatePlanetSeed();
  const candidates = BIOME_IDS.filter((id) => id !== previousBiomeId);
  const rng = createRng(seed);
  const nextBiome = candidates[Math.floor(rng() * candidates.length)];
  return createPlanetState(seed, nextBiome);
}
