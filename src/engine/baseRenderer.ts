import { FIXED_PALETTE, getPlanetPalette, PLANET_BIOMES } from '../constants/palette';
import {
  drawAlienSprite,
  drawHeroTimerDigits,
  drawPixelText3x5Centered,
  drawPixelText3x5Left,
  drawSproutSprite,
  drawTreeSprite,
  type TimerTypographyPalette,
} from '../constants/sprites';
import type { PlanetState, PomodoroPhase, TimerStatus } from '../types/game';
import type { GameSimulation } from './gameSimulation';
import {
  CANNON_X,
  COUNTER_LEFT_X,
  COUNTER_Y,
  HOLO_X,
  HOLO_Y,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  SHIP_X,
  TANK_X,
  TIMER_CENTER_X,
  TIMER_CENTER_Y,
  getSurfaceY,
  type PlanetSurfaceData,
} from './planetSurface';

export interface BaseRenderParams {
  ctx: CanvasRenderingContext2D;
  planet: PlanetState;
  surfaceData: PlanetSurfaceData;
  simulation: GameSimulation;
  phase: PomodoroPhase;
  status: TimerStatus;
  remainingMs: number;
  sessionProgress: number;
  energyValue: number;
  logicalHeight: number;
  topOffset: number;
}

/**
 * 惑星地表（荒廃ベース＋クレーター＋緑化パッチ）のオフスクリーンキャッシュ管理
 * greeningPercent や seed が変化したときだけ再生成して高FPSを維持する
 */
class TerrainCache {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private cachedKey = '';

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = LOGICAL_WIDTH;
    this.canvas.height = LOGICAL_HEIGHT;
    const context = this.canvas.getContext('2d');
    if (!context) throw new Error('TerrainCache Canvas 初期化失敗');
    context.imageSmoothingEnabled = false;
    this.ctx = context;
  }

  getCanvas(planet: PlanetState, surfaceData: PlanetSurfaceData): HTMLCanvasElement {
    const key = `${planet.seed}_${planet.biomeId}_${planet.greeningPercent}`;
    if (this.cachedKey === key) return this.canvas;
    this.cachedKey = key;

    const ctx = this.ctx;
    const palette = getPlanetPalette(planet.biomeId);
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // 1. 荒廃地表ベース（3階調の深度バンド、手前ほど暗影へ沈む）
    for (let x = 0; x < LOGICAL_WIDTH; x++) {
      const sy = getSurfaceY(x);
      const totalH = LOGICAL_HEIGHT - sy;
      ctx.fillStyle = palette.barrenHighlight;
      ctx.fillRect(x, sy, 1, Math.min(4, totalH));

      ctx.fillStyle = palette.barrenMid;
      ctx.fillRect(x, sy + 4, 1, Math.min(18, Math.max(0, totalH - 4)));

      ctx.fillStyle = palette.barrenShadow;
      ctx.fillRect(x, sy + 22, 1, Math.min(26, Math.max(0, totalH - 22)));

      ctx.fillStyle = palette.barrenDeep;
      ctx.fillRect(x, sy + 48, 1, Math.max(0, totalH - 48));
    }

    // 2. パッチ状緑化（#19383C -> #45767A -> #59E850）
    const pct = planet.greeningPercent;
    if (pct > 0) {
      for (const patch of surfaceData.greenPatches) {
        if (pct < patch.threshold) continue;
        const maturity = Math.min(1, (pct - patch.threshold) / 28);

        // 外側シャドウ (#19383C)
        drawPixelEllipse(ctx, patch.x, patch.y, patch.rx, patch.ry, FIXED_PALETTE.greenShadow);

        // 中間色 (#45767A)
        if (maturity > 0.25) {
          drawPixelEllipse(
            ctx,
            patch.x,
            patch.y - 1,
            Math.max(2, Math.floor(patch.rx * 0.72)),
            Math.max(2, Math.floor(patch.ry * 0.72)),
            FIXED_PALETTE.greenMid
          );
        }

        // 明るい草色 (#59E850)
        if (maturity > 0.55) {
          drawPixelEllipse(
            ctx,
            patch.x,
            patch.y - 1,
            Math.max(1, Math.floor(patch.rx * 0.45)),
            Math.max(1, Math.floor(patch.ry * 0.45)),
            FIXED_PALETTE.greenBright
          );
        }
      }

      // 前景最下部は深いティールシャドウに馴染ませる
      for (let x = 0; x < LOGICAL_WIDTH; x++) {
        const sy = getSurfaceY(x);
        const deepY = sy + 52;
        if (deepY < LOGICAL_HEIGHT) {
          ctx.fillStyle = FIXED_PALETTE.greenShadow;
          ctx.fillRect(x, deepY, 1, LOGICAL_HEIGHT - deepY);
        }
      }
    }

    // 3. クレーター（アウトラインレス、内部影＋下側1pxリムライト）
    for (const c of surfaceData.craters) {
      const innerColor =
        pct >= 65 && !c.keepBarren ? FIXED_PALETTE.greenShadow : palette.barrenDeep;
      const rimColor =
        pct >= 65 && !c.keepBarren ? FIXED_PALETTE.greenMid : palette.barrenHighlight;
      drawPixelEllipse(ctx, c.x, c.y, c.rx, c.ry, innerColor);
      // 手前縁の1pxリムライト
      ctx.fillStyle = rimColor;
      ctx.fillRect(c.x - Math.floor(c.rx * 0.6), c.y + c.ry - 1, Math.max(2, c.rx), 1);
    }

    // 4. 地平線の1pxリムライト（黒輪郭線は絶対に描かない）
    for (let x = 0; x < LOGICAL_WIDTH; x++) {
      const sy = getSurfaceY(x);
      const isGreenedEdge = pct >= 40 && ((x + planet.seed) % 100) < pct;
      ctx.fillStyle = isGreenedEdge ? FIXED_PALETTE.greenBright : palette.barrenRim;
      ctx.fillRect(x, sy, 1, 1);
    }

    return this.canvas;
  }
}

let terrainCacheInstance: TerrainCache | null = null;
function getTerrainCache(): TerrainCache {
  if (!terrainCacheInstance) {
    terrainCacheInstance = new TerrainCache();
  }
  return terrainCacheInstance;
}

/**
 * Pass 1: 180x320 Base Canvas の全描画（アンチエイリアスなし、アウトラインレス）
 */
export function renderBasePass(params: BaseRenderParams): void {
  const {
    ctx,
    planet,
    surfaceData,
    simulation,
    phase,
    status,
    remainingMs,
    sessionProgress,
    energyValue,
    logicalHeight,
    topOffset,
  } = params;

  ctx.imageSmoothingEnabled = false;
  const palette = getPlanetPalette(planet.biomeId);
  const t = simulation.elapsedTime;
  const lowFpsFrame = Math.floor(t * 3); // 地表オブジェクト・生命体用 3 FPS

  // --- Layer 0: Deep Space (#010101 全面 + ステータスバー裏までの上部紫帯) ---
  ctx.fillStyle = FIXED_PALETTE.deepSpace;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, logicalHeight);

  // 上部紫帯（画面最上端 y=0 から途切れなく描画）
  const band1H = 16 + Math.floor(topOffset * 0.45);
  const band2H = 14 + Math.floor(topOffset * 0.25);
  ctx.fillStyle = FIXED_PALETTE.topBandStart;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, band1H);
  ctx.fillStyle = FIXED_PALETTE.topBandMid;
  ctx.fillRect(0, band1H, LOGICAL_WIDTH, band2H);
  for (let x = 0; x < LOGICAL_WIDTH; x += 2) {
    ctx.fillRect(x, band1H + band2H, 1, 1);
  }

  // 上部延長領域（topOffset > 0 時）にもシード決定論的な星を散らす
  if (topOffset > 2) {
    const extraStars = Math.min(28, Math.floor(topOffset * 0.7));
    for (let i = 0; i < extraStars; i++) {
      const sx = ((planet.seed * (i + 11) * 73) >>> 0) % LOGICAL_WIDTH;
      const sy = 2 + (((planet.seed * (i + 3) * 37) >>> 0) % Math.max(4, topOffset + 4));
      ctx.fillStyle = i % 3 === 0 ? FIXED_PALETTE.laserCore : FIXED_PALETTE.starCrossCore;
      ctx.fillRect(sx, sy, 1, 1);
    }
  }

  // 基準 180x320 シーン座標へオフセットして描画
  ctx.save();
  ctx.translate(0, topOffset);

  // ドット星
  for (const s of surfaceData.dotStars) {
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x, s.y, 1, 1);
  }

  // 十字星（ドット <-> 十字を不規則トグル）
  for (const cs of surfaceData.crossStars) {
    const cycle = (t + cs.phase) % cs.period;
    const isCross = cycle < cs.period * 0.45;
    ctx.fillStyle = FIXED_PALETTE.starCrossCore;
    ctx.fillRect(cs.x, cs.y, 1, 1);
    if (isCross) {
      ctx.fillStyle = FIXED_PALETTE.laserCore;
      ctx.fillRect(cs.x - 1, cs.y, 1, 1);
      ctx.fillRect(cs.x + 1, cs.y, 1, 1);
      ctx.fillRect(cs.x, cs.y - 1, 1, 1);
      ctx.fillRect(cs.x, cs.y + 1, 1, 1);
    }
  }

  // 流れ星
  for (const ss of simulation.shootingStars) {
    ctx.fillStyle = FIXED_PALETTE.starCrossCore;
    ctx.fillRect(Math.round(ss.x), Math.round(ss.y), 2, 1);
    ctx.fillStyle = FIXED_PALETTE.laserAuraInner;
    ctx.fillRect(Math.round(ss.x - ss.vx * 0.03), Math.round(ss.y - ss.vy * 0.03), 1, 1);
  }

  // 遠景惑星（画面中央上部、アウトラインレス＋3階調＋1pxリムライト）
  drawDistantPlanet(ctx, surfaceData, palette);

  // --- Layer 1: Orbital Interception Zone ---
  // 彗星（岩体 #2B4047 ＋ 炎尾 #FFFF17 -> #FF6700）
  for (const c of simulation.comets) {
    const cx = Math.round(c.x);
    const cy = Math.round(c.y);
    const tailDirX = c.vx >= 0 ? -1 : 1;

    // 炎の尾
    ctx.fillStyle = FIXED_PALETTE.cometFlameEdge;
    ctx.fillRect(cx + tailDirX * 3, cy - 1, 3, 2);
    ctx.fillStyle = FIXED_PALETTE.cometFlameCore;
    ctx.fillRect(cx + tailDirX * 2, cy - 1, 2, 2);

    // 岩体（#2B4047 + #45767A + 右縁1pxリムライト）
    drawPixelEllipse(ctx, cx, cy, c.radius, c.radius, FIXED_PALETTE.cometRockSmoke);
    ctx.fillStyle = FIXED_PALETTE.greenMid;
    ctx.fillRect(cx - 1, cy - 1, 2, 2);
    ctx.fillStyle = FIXED_PALETTE.laserCore;
    ctx.fillRect(cx + c.radius - 1, cy - 1, 1, 2);

    // ロックオン中の赤い破線円環
    if (c.lockedOn) {
      drawDashedLockRing(ctx, cx, cy, c.radius + 5, FIXED_PALETTE.lockOnRed);
    }
  }

  // レーザービームコア (#BAFFFD)
  for (const l of simulation.lasers) {
    drawPixelLine(ctx, Math.round(l.x1), Math.round(l.y1), Math.round(l.x2), Math.round(l.y2), FIXED_PALETTE.laserCore);
  }

  // 撃墜時の青灰色煙 (#2B4047)
  for (const sm of simulation.smokes) {
    drawPixelEllipse(
      ctx,
      Math.round(sm.x),
      Math.round(sm.y),
      sm.radius,
      sm.radius,
      FIXED_PALETTE.cometRockSmoke
    );
  }

  // 火花ピクセル
  for (const sp of simulation.sparks) {
    ctx.fillStyle = sp.color;
    ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 1, 1);
  }

  // 落下中のエネルギー粒子
  for (const fp of simulation.fallingParticles) {
    ctx.fillStyle =
      fp.hue === 'sprout'
        ? FIXED_PALETTE.sprout
        : fp.hue === 'warm'
          ? FIXED_PALETTE.windowLight
          : FIXED_PALETTE.laserCore;
    ctx.fillRect(Math.round(fp.x), Math.round(fp.y), 2, 2);
  }

  // --- Layer 2: Planetary Surface ---
  const terrainCanvas = getTerrainCache().getCanvas(planet, surfaceData);
  ctx.drawImage(terrainCanvas, 0, 0);

  // 地表の暖かいライト・生態系オブジェクト（低FPS 3FPS）
  for (const obj of planet.objects) {
    const f = lowFpsFrame + obj.phaseOffset;
    if (obj.kind === 'light') {
      ctx.fillStyle = FIXED_PALETTE.windowLight;
      ctx.fillRect(Math.round(obj.x), Math.round(obj.y), 1, 1);
    } else if (obj.kind === 'sprout') {
      drawSproutSprite(ctx, obj.x, obj.y, f);
    } else if (obj.kind === 'tree') {
      drawTreeSprite(ctx, obj.x, obj.y, obj.variant, f);
    } else if (obj.kind === 'alien') {
      drawAlienSprite(ctx, obj.x, obj.y, obj.variant, f);
    }
  }

  // タップ・ドラッグ回収待ちの高輝度落下ドット（ドラッグ中のものは重複描画しない）
  for (const dot of planet.fallenDots) {
    if (simulation.draggedDots.some((d) => d.id === dot.id)) continue;
    const pulse = Math.floor(t * 4 + dot.phase) % 2 === 0;
    ctx.fillStyle =
      dot.hue === 'sprout'
        ? FIXED_PALETTE.sprout
        : dot.hue === 'warm'
          ? FIXED_PALETTE.windowLight
          : FIXED_PALETTE.uiCyan;
    ctx.fillRect(dot.x, dot.y, pulse ? 2 : 1, pulse ? 2 : 1);
    if (pulse) {
      ctx.fillStyle = FIXED_PALETTE.starCrossCore;
      ctx.fillRect(dot.x, dot.y, 1, 1);
    }
  }

  // ドラッグ回収中のエネルギー粒子（指に追従して宇宙船へ運ばれる）
  for (const d of simulation.draggedDots) {
    const px = Math.round(d.x);
    const py = Math.round(d.y);
    ctx.fillStyle =
      d.hue === 'sprout'
        ? FIXED_PALETTE.sprout
        : d.hue === 'warm'
          ? FIXED_PALETTE.windowLight
          : FIXED_PALETTE.uiCyan;
    ctx.fillRect(px - 1, py - 1, 3, 3);
    ctx.fillStyle = FIXED_PALETTE.starCrossCore;
    ctx.fillRect(px, py, 1, 1);
  }

  // 100%達成時の象徴的な一輪の花の開花（green-the-planet-uiux §1）
  if (planet.greeningPercent >= 100) {
    drawCompletionFlower(ctx, 64, getSurfaceY(64), lowFpsFrame);
  }

  // 垂直加算ライトピラーの芯（1pxロジカル幅）
  for (const lp of simulation.lightPillars) {
    const progress = 1 - lp.life / lp.maxLife;
    const height = Math.round(18 + progress * 24);
    ctx.fillStyle = FIXED_PALETTE.starCrossCore;
    ctx.fillRect(Math.round(lp.x), Math.round(lp.baseY - height), 1, height);
  }

  // --- 固定3ランドマーク（すべてアウトラインレス＋1pxリムライト） ---
  const greenerActive = simulation.greenerHolding && simulation.greenerHoldTime >= 0.22;
  drawEnergyTank(ctx, sessionProgress, phase, simulation.tankRipple, greenerActive, t);
  drawReuseCannon(ctx, simulation.cannonAngle, simulation.cannonFlash, status);
  drawSpaceship(ctx, planet.greeningPercent, t);

  // 100% 祝祭花火（Baseピクセル）
  for (const fw of simulation.fireworks) {
    for (const p of fw.particles) {
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
  }

  // --- Diegetic Pixel UI ---
  // 1. 中央大型タイマー (MM:SS) — ポモドーロ主機能UI
  drawCenterTimer(ctx, remainingMs, phase, status, t);

  // 2. 左側・地表上空のシアンエネルギーカウンタ (例: 5,318,117.E) — SKILL.md §7 原作形式
  drawEnergyCounter(ctx, energyValue);

  // 3. 右宇宙船上空の半透明ホログラム円盤（緑化率 %）
  drawGreeningHologram(ctx, planet.greeningPercent, t);

  ctx.restore();

  // --- 下部フルブリード: ホームインジケータ裏までダークティール地表をシームレス延長 ---
  const bottomStart = topOffset + LOGICAL_HEIGHT;
  if (bottomStart < logicalHeight) {
    ctx.fillStyle =
      planet.greeningPercent > 0 ? FIXED_PALETTE.greenShadow : palette.barrenDeep;
    ctx.fillRect(0, bottomStart, LOGICAL_WIDTH, logicalHeight - bottomStart);
  }
}

function drawDistantPlanet(
  ctx: CanvasRenderingContext2D,
  surfaceData: PlanetSurfaceData,
  palette: (typeof PLANET_BIOMES)[keyof typeof PLANET_BIOMES]
): void {
  const { cx, cy, radius, bandOffset, bandThickness, ringTilt } = surfaceData.distantPlanet;

  // 背面リング
  if (palette.hasRing) {
    drawPlanetRingHalf(ctx, cx, cy, radius + 16, Math.round((radius + 16) * ringTilt), palette.ringColor, true);
  }

  // 惑星本体（フラット3階調 + 影境界の微細チェッカーディザ + 1pxリムライト）
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const distSq = dx * dx + dy * dy;
      if (distSq > radius * radius) continue;

      const px = cx + dx;
      const py = cy + dy;

      // 光源は左上 (-0.6, -0.6) と仮定 -> 右下側が影、右端に1pxリムライト
      const lightDot = dx * -0.6 + dy * -0.6;
      const normalized = lightDot / radius;

      // 右下エッジに1pxリムライト
      const isEdge = distSq >= (radius - 1.2) * (radius - 1.2);
      if (isEdge && dx > 0 && dy > -radius * 0.3) {
        ctx.fillStyle = palette.distantRim;
        ctx.fillRect(px, py, 1, 1);
        continue;
      }

      if (normalized < -0.18) {
        ctx.fillStyle = palette.distantShade;
      } else if (normalized < -0.05 && (px + py) % 2 === 0) {
        // 境界のみの最小限ディザリング
        ctx.fillStyle = palette.distantShade;
      } else if (Math.abs(dy - bandOffset) < bandThickness / 2) {
        ctx.fillStyle = palette.distantBand;
      } else {
        ctx.fillStyle = palette.distantBase;
      }
      ctx.fillRect(px, py, 1, 1);
    }
  }

  // 前面リング
  if (palette.hasRing) {
    drawPlanetRingHalf(ctx, cx, cy, radius + 16, Math.round((radius + 16) * ringTilt), palette.ringColor, false);
  }
}

function drawPlanetRingHalf(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  backHalf: boolean
): void {
  ctx.fillStyle = color;
  for (let deg = 0; deg < 360; deg += 2) {
    const rad = (deg * Math.PI) / 180;
    const isBack = Math.sin(rad) < 0;
    if (isBack !== backHalf) continue;
    const x = Math.round(cx + Math.cos(rad) * rx);
    const y = Math.round(cy + Math.sin(rad) * ry);
    ctx.fillRect(x, y, 1, 1);
  }
}

function drawEnergyTank(
  ctx: CanvasRenderingContext2D,
  sessionProgress: number,
  phase: PomodoroPhase,
  ripple: number,
  greenerActive: boolean,
  t: number
): void {
  const baseY = getSurfaceY(TANK_X);
  const left = TANK_X - 8;
  const top = baseY - 30;
  const width = 16;
  const height = 24;

  // 台座支柱（pillar: アウトラインレス、3階調 + 右縁1pxリムライト）
  ctx.fillStyle = FIXED_PALETTE.greenShadow;
  ctx.fillRect(left + 2, baseY - 6, 12, 7);
  ctx.fillStyle = FIXED_PALETTE.cometRockSmoke;
  ctx.fillRect(left + 3, baseY - 6, 9, 5);
  ctx.fillStyle = FIXED_PALETTE.greenMid;
  ctx.fillRect(left + 3, baseY - 6, 4, 2);
  ctx.fillStyle = FIXED_PALETTE.tankRimBlue;
  ctx.fillRect(left + 13, baseY - 6, 1, 6);

  // ガラス容器本体（背景 #010101）
  ctx.fillStyle = FIXED_PALETTE.deepSpace;
  ctx.fillRect(left + 1, top + 2, width - 2, height - 4);

  // 液体レベル（Focus時は 0->100% 上昇、Break時は 100->0% 注入減少）
  const fillRatio = phase === 'focus' ? sessionProgress : Math.max(0, 1 - sessionProgress);
  const innerMaxH = height - 6;
  const fillH = Math.round(innerMaxH * Math.max(0, Math.min(1, fillRatio)));
  if (fillH > 0) {
    const liquidTop = top + height - 3 - fillH;
    ctx.fillStyle = greenerActive ? FIXED_PALETTE.tankLiquidLight : FIXED_PALETTE.tankLiquidDark;
    ctx.fillRect(left + 2, liquidTop, width - 4, fillH);
    // 上層と気泡ハイライト (#31A672 / 注入中は #92F260)
    ctx.fillStyle = greenerActive ? FIXED_PALETTE.sprout : FIXED_PALETTE.tankLiquidLight;
    ctx.fillRect(left + 2, liquidTop, width - 4, Math.min(2, fillH));
    if (ripple > 0.1 || fillH > 5) {
      const bubbleY = liquidTop + Math.max(1, Math.floor(((t * 6) % Math.max(2, fillH - 1))));
      ctx.fillStyle = FIXED_PALETTE.sprout;
      ctx.fillRect(left + 5, bubbleY, 1, 1);
    }
  }

  // 上下のキャップ（実測トークン3階調）
  ctx.fillStyle = FIXED_PALETTE.cometRockSmoke;
  ctx.fillRect(left, top, width, 3);
  ctx.fillRect(left, top + height - 3, width, 3);
  ctx.fillStyle = greenerActive ? FIXED_PALETTE.sprout : FIXED_PALETTE.greenMid;
  ctx.fillRect(left + 1, top, width - 4, 2);
  ctx.fillStyle = FIXED_PALETTE.laserCore;
  ctx.fillRect(left + 1, top, 4, 1);

  // 左側明るいハイライト & 右側1pxブルーリムライト（SKILL.md §3 例示準拠）
  ctx.fillStyle = FIXED_PALETTE.tankGlassHighlight;
  ctx.fillRect(left + 2, top + 4, 1, height - 8);
  ctx.fillStyle = FIXED_PALETTE.tankRimBlue;
  ctx.fillRect(left + width - 2, top + 3, 1, height - 6);
}

function drawReuseCannon(
  ctx: CanvasRenderingContext2D,
  angle: number,
  flash: number,
  status: TimerStatus
): void {
  const baseY = getSurfaceY(CANNON_X);

  // 砲身（回転、実測3階調）
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const barrelColor = flash > 0.2 ? FIXED_PALETTE.laserCore : FIXED_PALETTE.greenMid;
  for (let r = 2; r <= 12; r++) {
    const bx = Math.round(CANNON_X + cos * r);
    const by = Math.round(baseY - 7 + sin * r);
    ctx.fillStyle = barrelColor;
    ctx.fillRect(bx - 1, by - 1, 2, 2);
  }

  // ドーム本体（アウトラインレス、実測3階調）
  ctx.fillStyle = FIXED_PALETTE.greenShadow;
  ctx.fillRect(CANNON_X - 8, baseY - 6, 16, 7);
  ctx.fillStyle = FIXED_PALETTE.cometRockSmoke;
  ctx.fillRect(CANNON_X - 6, baseY - 9, 12, 4);
  ctx.fillStyle = flash > 0.2 ? FIXED_PALETTE.laserCore : FIXED_PALETTE.greenMid;
  ctx.fillRect(CANNON_X - 4, baseY - 10, 7, 2);

  // 1pxリムライト（右肩）
  ctx.fillStyle = FIXED_PALETTE.uiCyan;
  ctx.fillRect(CANNON_X + 6, baseY - 8, 1, 3);

  // 稼働状態インジケータ（極小1pxドット）
  ctx.fillStyle = status === 'running' ? FIXED_PALETTE.sprout : FIXED_PALETTE.uiCyan;
  ctx.fillRect(CANNON_X, baseY - 4, 2, 1);
}

function drawSpaceship(
  ctx: CanvasRenderingContext2D,
  greeningPercent: number,
  t: number
): void {
  const baseY = getSurfaceY(SHIP_X);
  const cx = SHIP_X;

  // 着陸脚
  ctx.fillStyle = FIXED_PALETTE.cometRockSmoke;
  ctx.fillRect(cx - 8, baseY - 2, 2, 3);
  ctx.fillRect(cx + 6, baseY - 2, 2, 3);

  // UFO円盤胴体（アウトラインレス実測3階調）
  ctx.fillStyle = FIXED_PALETTE.greenShadow;
  ctx.fillRect(cx - 12, baseY - 6, 24, 4);
  ctx.fillStyle = FIXED_PALETTE.cometRockSmoke;
  ctx.fillRect(cx - 10, baseY - 8, 20, 3);
  ctx.fillStyle = FIXED_PALETTE.greenMid;
  ctx.fillRect(cx - 7, baseY - 9, 13, 2);

  // 右縁 1px リムライト
  ctx.fillStyle = FIXED_PALETTE.uiCyanAlt;
  ctx.fillRect(cx + 11, baseY - 6, 1, 3);

  // 上部ガラスドーム
  ctx.fillStyle = FIXED_PALETTE.hologramFace;
  ctx.fillRect(cx - 5, baseY - 12, 10, 3);
  ctx.fillStyle = FIXED_PALETTE.hologramFaceAlt;
  ctx.fillRect(cx - 4, baseY - 12, 7, 2);
  ctx.fillStyle = FIXED_PALETTE.uiCyan;
  ctx.fillRect(cx + 4, baseY - 12, 1, 3);

  // 窓明かり (#FFE285) - 緑化進行または100%で点灯
  const litWindows = greeningPercent >= 100 ? 4 : Math.floor(greeningPercent / 25);
  const windowXs = [-7, -2, 3, 7];
  for (let i = 0; i < windowXs.length; i++) {
    const isLit = i < litWindows || (greeningPercent >= 100 && Math.floor(t * 2 + i) % 2 === 0);
    ctx.fillStyle = isLit ? FIXED_PALETTE.windowLight : FIXED_PALETTE.greenShadow;
    ctx.fillRect(cx + windowXs[i], baseY - 6, 2, 1);
  }
}

function getTimerTypographyPalette(
  phase: PomodoroPhase,
  status: TimerStatus
): TimerTypographyPalette {
  if (phase === 'break') {
    if (status === 'paused') {
      return {
        rimColor: FIXED_PALETTE.sprout,
        mainColor: FIXED_PALETTE.tankLiquidLight,
        midColor: FIXED_PALETTE.tankLiquidDark,
        shadowColor: FIXED_PALETTE.greenShadow,
      };
    }
    return {
      rimColor: FIXED_PALETTE.starCrossCore,
      mainColor: FIXED_PALETTE.sprout,
      midColor: FIXED_PALETTE.greenBright,
      shadowColor: FIXED_PALETTE.tankLiquidDark,
    };
  }

  if (status === 'paused') {
    return {
      rimColor: FIXED_PALETTE.laserCore,
      mainColor: FIXED_PALETTE.greenMid,
      midColor: FIXED_PALETTE.hologramFaceAlt,
      shadowColor: FIXED_PALETTE.hologramFace,
    };
  }

  return {
    rimColor: FIXED_PALETTE.starCrossCore,
    mainColor: FIXED_PALETTE.uiCyan,
    midColor: FIXED_PALETTE.uiCyanAlt,
    shadowColor: FIXED_PALETTE.hologramFaceAlt,
  };
}

function drawCenterTimer(
  ctx: CanvasRenderingContext2D,
  remainingMs: number,
  phase: PomodoroPhase,
  status: TimerStatus,
  t: number
): void {
  const totalSec = Math.ceil(remainingMs / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  const mm = String(min).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  const showColon = status !== 'paused' || Math.floor(t * 2) % 2 === 0;
  const label = `${mm}${showColon ? ':' : ' '}${ss}`;
  drawHeroTimerDigits(
    ctx,
    label,
    TIMER_CENTER_X,
    TIMER_CENTER_Y,
    getTimerTypographyPalette(phase, status)
  );
}

function drawEnergyCounter(ctx: CanvasRenderingContext2D, energyValue: number): void {
  const formatted = `${Math.max(0, Math.floor(energyValue)).toLocaleString('en-US')}.E`;
  drawPixelText3x5Left(ctx, formatted, COUNTER_LEFT_X, COUNTER_Y, FIXED_PALETTE.uiCyan);
}

function drawCompletionFlower(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  frame: number
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  const sway = frame % 2 === 1 ? 1 : 0;

  // 茎（#1C8146 -> #31A672）と葉（#92F260）
  ctx.fillStyle = FIXED_PALETTE.tankLiquidDark;
  ctx.fillRect(px, py - 4, 1, 4);
  ctx.fillStyle = FIXED_PALETTE.tankLiquidLight;
  ctx.fillRect(px, py - 7, 1, 3);
  ctx.fillStyle = FIXED_PALETTE.sprout;
  ctx.fillRect(px - 2, py - 4, 2, 1);
  ctx.fillRect(px + 1, py - 5, 2, 1);

  // 花びら（アウトラインレス、#F5A8CC + 右縁1px #F8FFFF リムライト）
  ctx.fillStyle = '#E08AAA';
  ctx.fillRect(px - 2 + sway, py - 10, 5, 3);
  ctx.fillStyle = '#F5A8CC';
  ctx.fillRect(px - 1 + sway, py - 11, 3, 4);
  ctx.fillStyle = FIXED_PALETTE.starCrossCore;
  ctx.fillRect(px + 2 + sway, py - 10, 1, 2);

  // 花芯 (#FFE285)
  ctx.fillStyle = FIXED_PALETTE.windowLight;
  ctx.fillRect(px + sway, py - 9, 1, 1);
}

function drawGreeningHologram(
  ctx: CanvasRenderingContext2D,
  greeningPercent: number,
  t: number
): void {
  const shipTopY = getSurfaceY(SHIP_X) - 13;

  // 宇宙船からの投影ガイドライン（控えめなドット線）
  ctx.fillStyle = FIXED_PALETTE.hologramFaceAlt;
  for (let y = HOLO_Y + 9; y < shipTopY; y += 2) {
    ctx.fillRect(HOLO_X, y, 1, 1);
  }

  // 半透明ホログラム円盤（面 #062F6D + 内側 #073F6E）
  drawPixelEllipse(ctx, HOLO_X, HOLO_Y, 17, 9, FIXED_PALETTE.hologramFace);
  drawPixelEllipse(ctx, HOLO_X, HOLO_Y, 13, 6, FIXED_PALETTE.hologramFaceAlt);

  // 円盤外周リム（100%時は穏やかなホログラム明滅で出発可能を示す — 矢印やバッジは置かない）
  const isReadyFlicker = greeningPercent >= 100 && Math.sin(t * 4.5) > 0.15;
  ctx.fillStyle = isReadyFlicker ? FIXED_PALETTE.laserCore : FIXED_PALETTE.uiCyanAlt;
  for (let deg = 0; deg < 360; deg += 10) {
    const rad = (deg * Math.PI) / 180;
    const px = Math.round(HOLO_X + Math.cos(rad) * 17);
    const py = Math.round(HOLO_Y + Math.sin(rad) * 9);
    ctx.fillRect(px, py, 1, 1);
  }

  // 中央パーセンテージ
  drawPixelText3x5Centered(
    ctx,
    `${greeningPercent}%`,
    HOLO_X,
    HOLO_Y,
    isReadyFlicker ? FIXED_PALETTE.starCrossCore : FIXED_PALETTE.uiCyanAlt
  );
}

function drawPixelEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string
): void {
  if (rx <= 0 || ry <= 0) return;
  ctx.fillStyle = color;
  for (let dy = -ry; dy <= ry; dy++) {
    const normY = dy / ry;
    const spanX = Math.floor(rx * Math.sqrt(Math.max(0, 1 - normY * normY)));
    if (spanX >= 0) {
      ctx.fillRect(Math.round(cx - spanX), Math.round(cy + dy), spanX * 2 + 1, 1);
    }
  }
}

function drawDashedLockRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
): void {
  ctx.fillStyle = color;
  for (let deg = 0; deg < 360; deg += 24) {
    for (let sub = 0; sub < 10; sub += 4) {
      const rad = ((deg + sub) * Math.PI) / 180;
      const px = Math.round(cx + Math.cos(rad) * r);
      const py = Math.round(cy + Math.sin(rad) * r);
      ctx.fillRect(px, py, 1, 1);
    }
  }
}

function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string
): void {
  ctx.fillStyle = color;
  let cx = x0;
  let cy = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    ctx.fillRect(cx, cy, 1, 1);
    if (cx === x1 && cy === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
  }
}
