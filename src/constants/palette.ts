import type { PlanetBiomeId, PlanetPalette } from '../types/game';

// 全惑星共通の固定カラートークン（SKILL.md §4.1 / §4.4 / §2 / §7 の実測値に厳密準拠）
export const FIXED_PALETTE = {
  deepSpace: '#010101',
  topBandStart: '#160715',
  topBandMid: '#0B070F',
  starCrossCore: '#F8FFFF',
  // §4.4 実測値: 芯 #F8FFFF から外縁 #092245 へのグラデーションの中間値・外縁値
  starHaloMid: '#0F2A55',
  starHaloOuter: '#092245',
  greenShadow: '#19383C',
  greenMid: '#45767A',
  greenBright: '#59E850',
  sprout: '#92F260',
  tankLiquidDark: '#1C8146',
  tankLiquidLight: '#31A672',
  // §4.1 実測トークン（レーザーコア兼ガラスハイライト）
  tankGlassHighlight: '#BAFFFD',
  // §4.4 実測値: タンク右縁 1px ブルーリムライト
  tankRimBlue: '#80A8D8',
  uiCyan: '#27F4FF',
  uiCyanAlt: '#2CF1FF',
  hologramFace: '#062F6D',
  hologramFaceAlt: '#073F6E',
  laserCore: '#BAFFFD',
  // §4.4 実測値: レーザーオーラのグラデーション（内側 #55A2F2 → 外側 #07306A）
  laserAuraInner: '#55A2F2',
  laserAuraOuter: '#07306A',
  cometFlameCore: '#FFFF17',
  cometFlameEdge: '#FF6700',
  cometRockSmoke: '#2B4047',
  windowLight: '#FFE285',
  // §4.4 実測値（小さいJPEGキャプチャからの採取のため近似値）
  lockOnRed: '#FA5512',
  // §4.2 紫帯レンジ（ネビュラ帯に共用）
  nebulaPurple: '#503050',
  // §7 / §4.4 実測値: モーダルパネル地 #101030〜#103030（端色 #102539）および青丸ボタン #1B5C96
  modalBg: '#101030',
  modalPanelEdge: '#102539',
  modalCardBg: '#103030',
  // 薄枠線のみ実測採取不可のため暫定値
  modalBorder: '#2C5F7D',
  modalButton: '#1B5C96',
  // モーダル内NEWバッジ・100%達成時花火VFX専用（通常プレイ画面の地形や恒常VFXでは使用禁止）
  celebrationMagenta: '#FF00AA',
} as const;

// 宇宙船内部コンソール画面のパレット（ダークティール統一 × メイン画面シアン調和コバルトブルー）
export const CONSOLE_PALETTE = {
  wallDark: '#060B10',
  wallMid: '#0F1B22',
  pipeDark: '#16242C',
  pipeMid: '#2B4047',
  pipeLight: '#45767A',
  casingShadow: '#19383C',
  casingBody: '#2B4047',
  casingHighlight: '#45767A',
  casingRim: '#27F4FF',
  screenBg: '#074B9E',
  screenBgBottom: '#053A7D',
  btnFill: '#043678',
  btnBorder: '#5CC4FF',
  btnInnerShadow: '#022250',
  highlightBorder: '#BAFFFD',
  darkActionBg: '#062F6D',
  darkActionBorder: '#5CC4FF',
  darkActionShadow: '#03193D',
  sectionFrame: '#E8F6FF',
  greenNavHighlight: '#59E850',
  greenNavBg: '#1C8146',
  greenNavShadow: '#104F2B',
  tubeGlow: '#92F260',
  floorSlate: '#0F1B22',
  floorDark: '#060B10',
  nixieBg: '#120908',
  nixieTubeBorder: '#2C1B18',
  nixieOrange: '#FF7A29',
  nixieGlow: '#FF6700',
} as const;

// 惑星バイオーム別の可変パレット
// - 実測ベース（SKILL.md §4.2 実測サンプル準拠）: lunar-ash, ochre-dune, amethyst-dust
// - 派生バイオーム（低彩度基調・4段ベタ塗り・緑化時は固定緑 #19383C -> #59E850 へ収束）: glacial-slate, rust-canyon, obsidian-moss
export const PLANET_BIOMES: Record<PlanetBiomeId, PlanetPalette> = {
  // [実測ベース] §4.2 月面グレー系 (#B1BFAF / #697675)
  'lunar-ash': {
    id: 'lunar-ash',
    label: '月面グレー',
    barrenHighlight: '#B1BFAF',
    barrenMid: '#697675',
    barrenShadow: '#3D494B',
    barrenDeep: '#1E272A',
    barrenRim: '#CBD6C9',
    distantBase: '#7FA7C7',
    distantShade: '#4B6C8A',
    distantBand: '#A3C4DC',
    distantRim: '#C7E2F4',
    hasRing: false,
    ringColor: '#8FB2CE',
    nebulaTint: '#251536',
  },
  // [実測ベース] §4.2 砂漠オレンジ系 (#725D3C – #F99001) + 遠景ピンク (#F5A8CC / #E08AAA)
  'ochre-dune': {
    id: 'ochre-dune',
    label: '砂漠オレンジ',
    barrenHighlight: '#F99001',
    barrenMid: '#A66E2E',
    barrenShadow: '#725D3C',
    barrenDeep: '#33281D',
    barrenRim: '#FFB85C',
    distantBase: '#F5A8CC',
    distantShade: '#E08AAA',
    distantBand: '#F8C6DD',
    distantRim: '#FFE0EE',
    hasRing: false,
    ringColor: '#F2B8D2',
    nebulaTint: '#2B1328',
  },
  // [派生] 低彩度氷結ブルー系（4段ベタ塗り、緑化時 #19383C -> #59E850 収束）
  'glacial-slate': {
    id: 'glacial-slate',
    label: '氷結ブルー',
    barrenHighlight: '#9BB8CC',
    barrenMid: '#5D7A8E',
    barrenShadow: '#4A667A',
    barrenDeep: '#1B2A36',
    barrenRim: '#CBE3F2',
    distantBase: '#87D1B8',
    distantShade: '#4B8E7A',
    distantBand: '#B4E8D5',
    distantRim: '#D8F6EA',
    hasRing: true,
    ringColor: '#9ED6C8',
    nebulaTint: '#141B36',
  },
  // [実測ベース] §4.2 紫帯系 (#503050 レンジ)
  'amethyst-dust': {
    id: 'amethyst-dust',
    label: '紫霞ダスト',
    barrenHighlight: '#9C7BA0',
    barrenMid: '#6E4E72',
    barrenShadow: '#503050',
    barrenDeep: '#241428',
    barrenRim: '#C2A3C7',
    distantBase: '#E6B980',
    distantShade: '#B08250',
    distantBand: '#F2D2A2',
    distantRim: '#FAE4C4',
    hasRing: true,
    ringColor: '#D9B68C',
    nebulaTint: '#26112C',
  },
  // [派生] 低彩度赤土系（4段ベタ塗り、緑化時 #19383C -> #59E850 収束）
  'rust-canyon': {
    id: 'rust-canyon',
    label: '赤土キャニオン',
    barrenHighlight: '#A87B70',
    barrenMid: '#7D5850',
    barrenShadow: '#593D38',
    barrenDeep: '#291C1B',
    barrenRim: '#C79B90',
    distantBase: '#8FA2D4',
    distantShade: '#5A6D9E',
    distantBand: '#B6C5EA',
    distantRim: '#D7E0F6',
    hasRing: false,
    ringColor: '#A9B8DF',
    nebulaTint: '#23142C',
  },
  // [派生] 低彩度玄武岩系（4段ベタ塗り、緑化時 #19383C -> #59E850 収束）
  'obsidian-moss': {
    id: 'obsidian-moss',
    label: '玄武岩スレート',
    barrenHighlight: '#7D8885',
    barrenMid: '#54605F',
    barrenShadow: '#3C4648',
    barrenDeep: '#182023',
    barrenRim: '#A5B2AE',
    distantBase: '#C8A4D6',
    distantShade: '#8C689C',
    distantBand: '#DFC5EA',
    distantRim: '#F0DFF7',
    hasRing: true,
    ringColor: '#C5A6D4',
    nebulaTint: '#1D1230',
  },
};

export const BIOME_IDS = Object.keys(PLANET_BIOMES) as PlanetBiomeId[];

/**
 * バイオームIDを許可リスト検証し、不正値やプロトタイプキーでも安全なパレットを返す
 */
export function getPlanetPalette(biomeId: string): PlanetPalette {
  if (Object.hasOwn(PLANET_BIOMES, biomeId)) {
    return PLANET_BIOMES[biomeId as PlanetBiomeId];
  }
  return PLANET_BIOMES['lunar-ash'];
}

// 白飛び防止ガードレール: 加算合成レイヤーの各要素アルファ上限を 0.15〜0.4 に制限（SKILL.md §1 準拠）
export const GLOW_ALPHA_SOFT_MIN = 0.15;
export const GLOW_ALPHA_MAX = 0.4;

/**
 * 加算合成要素のアルファ値を上限キャップする（0〜maxAlpha、最大 0.4）
 */
export function capGlowAlpha(alpha: number, maxAlpha: number = GLOW_ALPHA_MAX): number {
  const upper = Math.min(GLOW_ALPHA_MAX, maxAlpha);
  return Math.max(0, Math.min(upper, alpha));
}
