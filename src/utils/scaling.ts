import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../engine/planetSurface';

export interface OptimalViewportSize {
  width: number;
  height: number;
  logicalWidth: number;
  logicalHeight: number;
  topOffset: number;
  glowDpr: number;
}

/**
 * 縦長モバイル端末では上下黒帯ゼロのフルブリード（論理幅180固定、論理高さ動的計算）を行い、
 * 横長・PC画面では高さ基準の9:16最大フィットを行う
 * Glow Canvas の DPR 上限は 2.0 に厳格制限する
 */
export function computeOptimalViewportSize(
  availW: number,
  availH: number,
  realDpr: number
): OptimalViewportSize {
  if (availW <= 0 || availH <= 0) {
    return {
      width: LOGICAL_WIDTH,
      height: LOGICAL_HEIGHT,
      logicalWidth: LOGICAL_WIDTH,
      logicalHeight: LOGICAL_HEIGHT,
      topOffset: 0,
      glowDpr: 1,
    };
  }

  const safeDpr = Number.isFinite(realDpr) && realDpr > 0 ? realDpr : 1;
  const glowDpr = Math.min(Math.max(safeDpr, 1), 2.0);
  const baseRatio = LOGICAL_HEIGHT / LOGICAL_WIDTH;

  if (availH / availW >= baseRatio) {
    // 縦長画面: ビューポート全体を隙間なく埋めるフルブリード
    const width = Math.floor(availW);
    const height = Math.floor(availH);
    const logicalHeight = Math.max(LOGICAL_HEIGHT, Math.round(LOGICAL_WIDTH * (height / width)));
    const topOffset = Math.round((logicalHeight - LOGICAL_HEIGHT) * 0.45);
    return {
      width,
      height,
      logicalWidth: LOGICAL_WIDTH,
      logicalHeight,
      topOffset,
      glowDpr,
    };
  }

  // 横長・正方形画面（PC・タブレット・横持ち）: 高さ基準 9:16 フィット
  const scale = availH / LOGICAL_HEIGHT;
  const width = Math.max(1, Math.min(Math.floor(availW), Math.floor(LOGICAL_WIDTH * scale)));
  const height = Math.max(1, Math.floor(availH));

  return {
    width,
    height,
    logicalWidth: LOGICAL_WIDTH,
    logicalHeight: LOGICAL_HEIGHT,
    topOffset: 0,
    glowDpr,
  };
}
