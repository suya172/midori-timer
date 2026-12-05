import { PLANET_BIOMES } from '../constants/palette';
import type {
  AppSettings,
  DiscoveredPlanet,
  FallenDot,
  PersistedState,
  PlanetBiomeId,
  PlanetState,
  SurfaceObject,
  SurfaceObjectKind,
} from '../types/game';
import { createPlanetState } from './prng';

const STORAGE_KEY = 'midori_timer_state_v1';

// ストレージ改ざん・肥大化対策の上限定数
const MAX_STORAGE_CHARS = 65_536;
const MAX_OBJECTS = 60;
const MAX_FALLEN_DOTS = 12;
const MAX_DISCOVERED_PLANETS = 200;
const MAX_TEXT_LENGTH = 64;
const MAX_FOCUS_SECONDS = 315_360_000;

const VALID_OBJECT_KINDS = new Set<SurfaceObjectKind>(['sprout', 'tree', 'light', 'alien']);
const VALID_DOT_HUES = new Set<FallenDot['hue']>(['cyan', 'sprout', 'warm']);

export const DEFAULT_SETTINGS: AppSettings = {
  focusMinutes: 25,
  breakMinutes: 5,
  volume: 0.65,
  ambientEnabled: true,
  wakeLockEnabled: true,
  fastTestMode: false,
};

/**
 * 初期状態を生成する（初回は月面グレー系の落ち着いた惑星から開始）
 */
export function createInitialPersistedState(): PersistedState {
  const initialPlanet = createPlanetState(420713, 'lunar-ash');
  return {
    version: 1,
    currentPlanet: initialPlanet,
    discoveredPlanets: [
      {
        seed: initialPlanet.seed,
        name: initialPlanet.name,
        biomeId: initialPlanet.biomeId,
        greeningPercent: 0,
        discoveredAt: Date.now(),
        isNew: false,
      },
    ],
    totalFocusSeconds: 0,
    settings: { ...DEFAULT_SETTINGS },
  };
}

/**
 * localStorage から永続化状態を読み込む（サイズ制限・スキーマ検証・破損時フォールバック）
 */
export function loadPersistedState(): PersistedState {
  const fallback = createInitialPersistedState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw || raw.length > MAX_STORAGE_CHARS) {
      return fallback;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.currentPlanet)) {
      return fallback;
    }

    const rawSettings = isRecord(parsed.settings) ? parsed.settings : {};
    const settings: AppSettings = {
      focusMinutes: clampNumber(rawSettings.focusMinutes, 1, 90, DEFAULT_SETTINGS.focusMinutes),
      breakMinutes: clampNumber(rawSettings.breakMinutes, 1, 60, DEFAULT_SETTINGS.breakMinutes),
      volume: clampNumber(rawSettings.volume, 0, 1, DEFAULT_SETTINGS.volume),
      ambientEnabled:
        typeof rawSettings.ambientEnabled === 'boolean'
          ? rawSettings.ambientEnabled
          : DEFAULT_SETTINGS.ambientEnabled,
      wakeLockEnabled:
        typeof rawSettings.wakeLockEnabled === 'boolean'
          ? rawSettings.wakeLockEnabled
          : DEFAULT_SETTINGS.wakeLockEnabled,
      fastTestMode:
        typeof rawSettings.fastTestMode === 'boolean'
          ? rawSettings.fastTestMode
          : DEFAULT_SETTINGS.fastTestMode,
    };

    const currentPlanet = sanitizePlanetState(parsed.currentPlanet, fallback.currentPlanet);
    const discoveredPlanets = sanitizeDiscoveredPlanets(
      parsed.discoveredPlanets,
      fallback.discoveredPlanets
    );

    const totalFocusSeconds =
      typeof parsed.totalFocusSeconds === 'number' &&
      Number.isFinite(parsed.totalFocusSeconds) &&
      parsed.totalFocusSeconds >= 0
        ? Math.min(MAX_FOCUS_SECONDS, Math.floor(parsed.totalFocusSeconds))
        : 0;

    return {
      version: 1,
      currentPlanet,
      discoveredPlanets,
      totalFocusSeconds,
      settings,
    };
  } catch {
    return fallback;
  }
}

/**
 * localStorage へ安全に保存する
 */
export function savePersistedState(state: PersistedState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ストレージ容量超過やプライベートブラウズ制限時は無視
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidBiomeId(value: unknown): value is PlanetBiomeId {
  return typeof value === 'string' && Object.hasOwn(PLANET_BIOMES, value);
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function sanitizeSeed(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const floored = Math.floor(value);
  return floored >= 1 && floored <= 999_999_999 ? floored : fallback;
}

function sanitizeText(value: unknown, maxLen: number, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function sanitizeSurfaceObject(item: unknown, idx: number): SurfaceObject | null {
  if (!isRecord(item)) return null;
  if (typeof item.kind !== 'string' || !VALID_OBJECT_KINDS.has(item.kind as SurfaceObjectKind)) {
    return null;
  }

  const x = clampNumber(item.x, 0, 180, -1);
  const y = clampNumber(item.y, 0, 320, -1);
  if (x < 0 || y < 0) return null;

  return {
    id: sanitizeText(item.id, MAX_TEXT_LENGTH, `obj_${idx}`),
    kind: item.kind as SurfaceObjectKind,
    x,
    y,
    variant: Math.floor(clampNumber(item.variant, 0, 100, 0)),
    phaseOffset: clampNumber(item.phaseOffset, 0, 1000, 0),
    baseX: clampNumber(item.baseX, 0, 180, x),
  };
}

function sanitizeFallenDot(item: unknown, idx: number): FallenDot | null {
  if (!isRecord(item)) return null;
  if (typeof item.hue !== 'string' || !VALID_DOT_HUES.has(item.hue as FallenDot['hue'])) {
    return null;
  }

  const x = clampNumber(item.x, 0, 180, -1);
  const y = clampNumber(item.y, 0, 320, -1);
  if (x < 0 || y < 0) return null;

  return {
    id: sanitizeText(item.id, MAX_TEXT_LENGTH, `dot_${idx}`),
    x,
    y,
    hue: item.hue as FallenDot['hue'],
    phase: clampNumber(item.phase, 0, 1000, 0),
  };
}

function sanitizePlanetState(raw: Record<string, unknown>, fallback: PlanetState): PlanetState {
  const objects: SurfaceObject[] = [];
  if (Array.isArray(raw.objects)) {
    for (let i = 0; i < raw.objects.length && objects.length < MAX_OBJECTS; i++) {
      const sanitized = sanitizeSurfaceObject(raw.objects[i], i);
      if (sanitized) objects.push(sanitized);
    }
  }

  const fallenDots: FallenDot[] = [];
  if (Array.isArray(raw.fallenDots)) {
    for (let i = 0; i < raw.fallenDots.length && fallenDots.length < MAX_FALLEN_DOTS; i++) {
      const sanitized = sanitizeFallenDot(raw.fallenDots[i], i);
      if (sanitized) fallenDots.push(sanitized);
    }
  }

  const completedAt =
    typeof raw.completedAt === 'number' && Number.isFinite(raw.completedAt) && raw.completedAt >= 0
      ? Math.floor(raw.completedAt)
      : undefined;

  return {
    seed: sanitizeSeed(raw.seed, fallback.seed),
    name: sanitizeText(raw.name, MAX_TEXT_LENGTH, fallback.name),
    biomeId: isValidBiomeId(raw.biomeId) ? raw.biomeId : fallback.biomeId,
    greeningPercent: clampNumber(raw.greeningPercent, 0, 100, 0),
    objects,
    fallenDots,
    ...(completedAt !== undefined ? { completedAt } : {}),
  };
}

function sanitizeDiscoveredPlanets(
  rawList: unknown,
  fallback: DiscoveredPlanet[]
): DiscoveredPlanet[] {
  if (!Array.isArray(rawList)) return fallback;

  const result: DiscoveredPlanet[] = [];
  const seenSeeds = new Set<number>();

  for (let i = 0; i < rawList.length && result.length < MAX_DISCOVERED_PLANETS; i++) {
    const item = rawList[i];
    if (!isRecord(item)) continue;

    const seed = sanitizeSeed(item.seed, -1);
    if (seed < 0 || seenSeeds.has(seed)) continue;
    seenSeeds.add(seed);

    const biomeId: PlanetBiomeId = isValidBiomeId(item.biomeId) ? item.biomeId : 'lunar-ash';
    const discoveredAt =
      typeof item.discoveredAt === 'number' &&
      Number.isFinite(item.discoveredAt) &&
      item.discoveredAt >= 0
        ? Math.floor(item.discoveredAt)
        : Date.now();
    const completedAt =
      typeof item.completedAt === 'number' &&
      Number.isFinite(item.completedAt) &&
      item.completedAt >= 0
        ? Math.floor(item.completedAt)
        : undefined;

    result.push({
      seed,
      name: sanitizeText(item.name, MAX_TEXT_LENGTH, `P-${seed}`),
      biomeId,
      greeningPercent: clampNumber(item.greeningPercent, 0, 100, 0),
      discoveredAt,
      ...(completedAt !== undefined ? { completedAt } : {}),
      isNew: typeof item.isNew === 'boolean' ? item.isNew : false,
    });
  }

  return result.length > 0 ? result : fallback;
}
