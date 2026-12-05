import { FIXED_PALETTE, getPlanetPalette, capGlowAlpha } from '../constants/palette';
import type { PlanetState, PomodoroPhase, TimerStatus } from '../types/game';
import type { GameSimulation } from './gameSimulation';
import {
  CANNON_X,
  COUNTER_LEFT_X,
  COUNTER_Y,
  HOLO_X,
  HOLO_Y,
  LOGICAL_WIDTH,
  SHIP_X,
  TANK_X,
  TIMER_CENTER_X,
  TIMER_CENTER_Y,
  getSurfaceY,
  type PlanetSurfaceData,
} from './planetSurface';

export interface GlowRenderParams {
  canvas: HTMLCanvasElement;
  planet: PlanetState;
  surfaceData: PlanetSurfaceData;
  simulation: GameSimulation;
  phase: PomodoroPhase;
  status: TimerStatus;
  sessionProgress: number;
  logicalHeight: number;
  topOffset: number;
}

/**
 * Pass 2: Glow Canvas レンダラー（SKILL.md §1 準拠）
 * 1/3 解像度オフスクリーンバッファ（raw -> blur）上で加算合成（アルファ上限 0.15〜0.4）と
 * ガウシアンぼかしを完結させてから、表示用 Glow Canvas へ合成する（Base 層は一切ぼかさない）
 */
export class GlowRenderer {
  private rawBloomCanvas: HTMLCanvasElement;
  private rawBloomCtx: CanvasRenderingContext2D;
  private blurBloomCanvas: HTMLCanvasElement;
  private blurBloomCtx: CanvasRenderingContext2D;

  constructor() {
    this.rawBloomCanvas = document.createElement('canvas');
    const rawCtx = this.rawBloomCanvas.getContext('2d');
    if (!rawCtx) throw new Error('GlowRenderer rawBloomCanvas 初期化失敗');
    this.rawBloomCtx = rawCtx;

    this.blurBloomCanvas = document.createElement('canvas');
    const blurCtx = this.blurBloomCanvas.getContext('2d');
    if (!blurCtx) throw new Error('GlowRenderer blurBloomCanvas 初期化失敗');
    this.blurBloomCtx = blurCtx;
  }

  render(params: GlowRenderParams): void {
    const {
      canvas,
      planet,
      surfaceData,
      simulation,
      phase,
      status,
      sessionProgress,
      logicalHeight,
      topOffset,
    } = params;
    const displayCtx = canvas.getContext('2d');
    if (!displayCtx) return;

    const glowW = canvas.width;
    const glowH = canvas.height;
    if (glowW <= 0 || glowH <= 0) return;

    // 1/3 解像度オフスクリーンバッファ（SKILL.md §1: 1/2〜1/4 of display resolution）
    const bloomW = Math.max(90, Math.round(glowW / 3));
    const bloomH = Math.max(160, Math.round(glowH / 3));
    if (this.rawBloomCanvas.width !== bloomW || this.rawBloomCanvas.height !== bloomH) {
      this.rawBloomCanvas.width = bloomW;
      this.rawBloomCanvas.height = bloomH;
      this.blurBloomCanvas.width = bloomW;
      this.blurBloomCanvas.height = bloomH;
    }

    const bCtx = this.rawBloomCtx;
    const sx = bloomW / LOGICAL_WIDTH;
    const sy = bloomH / logicalHeight;
    const t = simulation.elapsedTime;
    const palette = getPlanetPalette(planet.biomeId);
    const yOff = (ly: number) => (ly + topOffset) * sy;

    bCtx.save();
    bCtx.globalCompositeOperation = 'source-over';
    bCtx.clearRect(0, 0, bloomW, bloomH);
    bCtx.globalCompositeOperation = 'lighter';

    // 1. 最上部大気パープル帯グロー（画面最上端 y=0 からフルブリード）
    const topGlowH = (38 + topOffset * 0.55) * sy;
    const topGrad = bCtx.createLinearGradient(0, 0, 0, topGlowH);
    topGrad.addColorStop(0, hexToRgba(FIXED_PALETTE.topBandStart, capGlowAlpha(0.28, 0.35)));
    topGrad.addColorStop(0.55, hexToRgba(FIXED_PALETTE.topBandMid, capGlowAlpha(0.18, 0.35)));
    topGrad.addColorStop(1, 'rgba(0,0,0,0)');
    bCtx.fillStyle = topGrad;
    bCtx.fillRect(0, 0, bloomW, topGlowH);

    // 1b. 宇宙空間を横切る紫星雲帯（SKILL.md §2: Purple nebula bands）
    const nebulaGrad = bCtx.createLinearGradient(0, yOff(40), bloomW, yOff(130));
    nebulaGrad.addColorStop(0, 'rgba(0,0,0,0)');
    nebulaGrad.addColorStop(0.45, hexToRgba(FIXED_PALETTE.nebulaPurple, capGlowAlpha(0.15, 0.2)));
    nebulaGrad.addColorStop(1, 'rgba(0,0,0,0)');
    bCtx.fillStyle = nebulaGrad;
    bCtx.fillRect(0, yOff(35), bloomW, 110 * sy);

    // 2. 遠景惑星の大気ハロー
    const dp = surfaceData.distantPlanet;
    drawRadialGlow(
      bCtx,
      dp.cx * sx,
      yOff(dp.cy),
      (dp.radius + 14) * sx,
      palette.distantBase,
      capGlowAlpha(0.18, 0.35)
    );

    // 3. 明滅中の十字星グロー（実測3段階グラデーション: 芯 #F8FFFF -> 中間 #0F2A55 -> 外縁 #092245）
    for (const cs of surfaceData.crossStars) {
      const cycle = (t + cs.phase) % cs.period;
      if (cycle >= cs.period * 0.45) continue;
      drawStarHaloGlow(bCtx, cs.x * sx, yOff(cs.y), 6.2 * sx, capGlowAlpha(0.32, 0.35));
    }

    // 4. 彗星の炎テールグロー（SKILL.md §4.1: red glow tail）
    for (const c of simulation.comets) {
      const tailX = c.x - Math.sign(c.vx || 1) * 7;
      const tailY = c.y - Math.sign(c.vy || 0) * 3;
      const tailGrad = bCtx.createLinearGradient(c.x * sx, yOff(c.y), tailX * sx, yOff(tailY));
      tailGrad.addColorStop(0, hexToRgba(FIXED_PALETTE.cometFlameEdge, capGlowAlpha(0.26, 0.35)));
      tailGrad.addColorStop(1, 'rgba(0,0,0,0)');
      bCtx.strokeStyle = tailGrad;
      bCtx.lineWidth = Math.max(2, 4 * sx);
      bCtx.lineCap = 'round';
      bCtx.beginPath();
      bCtx.moveTo(c.x * sx, yOff(c.y));
      bCtx.lineTo(tailX * sx, yOff(tailY));
      bCtx.stroke();

      drawRadialGlow(
        bCtx,
        c.x * sx,
        yOff(c.y),
        6 * sx,
        FIXED_PALETTE.cometFlameEdge,
        capGlowAlpha(0.20, 0.35)
      );
    }

    // 5. レーザーオーラ（実測グラデーション: 内側 #55A2F2 -> 外側 #07306A）
    for (const l of simulation.lasers) {
      const ratio = Math.max(0, l.life / l.maxLife);
      bCtx.lineCap = 'round';
      bCtx.strokeStyle = hexToRgba(FIXED_PALETTE.laserAuraOuter, capGlowAlpha(0.30 * ratio, 0.35));
      bCtx.lineWidth = Math.max(3, 6.0 * sx);
      bCtx.beginPath();
      bCtx.moveTo(l.x1 * sx, yOff(l.y1));
      bCtx.lineTo(l.x2 * sx, yOff(l.y2));
      bCtx.stroke();

      bCtx.strokeStyle = hexToRgba(FIXED_PALETTE.laserAuraInner, capGlowAlpha(0.24 * ratio, 0.35));
      bCtx.lineWidth = Math.max(1.5, 2.8 * sx);
      bCtx.beginPath();
      bCtx.moveTo(l.x1 * sx, yOff(l.y1));
      bCtx.lineTo(l.x2 * sx, yOff(l.y2));
      bCtx.stroke();
    }

    // 6. リユース砲タップ時の微小発光フィードバック
    if (simulation.cannonFlash > 0.02) {
      drawRadialGlow(
        bCtx,
        CANNON_X * sx,
        yOff(getSurfaceY(CANNON_X) - 6),
        14 * sx,
        FIXED_PALETTE.uiCyan,
        capGlowAlpha(0.30 * simulation.cannonFlash, 0.35)
      );
    }

    // 7. 発光する双葉・暖かい窓明かり
    const sproutCount = planet.objects.filter((o) => o.kind === 'sprout').length;
    const sproutAlpha = capGlowAlpha(sproutCount > 12 ? 0.14 : 0.21, 0.35);
    for (const obj of planet.objects) {
      if (obj.kind === 'sprout') {
        drawRadialGlow(
          bCtx,
          obj.x * sx,
          yOff(obj.y - 3),
          4.5 * sx,
          FIXED_PALETTE.sprout,
          sproutAlpha
        );
      } else if (obj.kind === 'light') {
        drawRadialGlow(
          bCtx,
          obj.x * sx,
          yOff(obj.y),
          4.0 * sx,
          FIXED_PALETTE.windowLight,
          capGlowAlpha(0.18, 0.35)
        );
      }
    }

    // 8. 回収待ち＆ドラッグ中落下ドットの誘目グロー
    for (const dot of planet.fallenDots) {
      if (simulation.draggedDots.some((d) => d.id === dot.id)) continue;
      const color =
        dot.hue === 'sprout'
          ? FIXED_PALETTE.sprout
          : dot.hue === 'warm'
            ? FIXED_PALETTE.windowLight
            : FIXED_PALETTE.uiCyan;
      drawRadialGlow(bCtx, dot.x * sx, yOff(dot.y), 5.5 * sx, color, capGlowAlpha(0.24, 0.35));
    }
    for (const d of simulation.draggedDots) {
      const color =
        d.hue === 'sprout'
          ? FIXED_PALETTE.sprout
          : d.hue === 'warm'
            ? FIXED_PALETTE.windowLight
            : FIXED_PALETTE.uiCyan;
      drawRadialGlow(bCtx, d.x * sx, yOff(d.y), 6.5 * sx, color, capGlowAlpha(0.22, 0.35));
    }

    // 8b. グリーナー Ready-state / 長押し注入脈動グロー
    const isGreenerReady =
      (simulation.greenerHolding && simulation.greenerHoldTime >= 0.22) ||
      (planet.greeningPercent < 100 && (phase === 'break' || sessionProgress >= 0.85));
    if (isGreenerReady) {
      const pulse = 0.7 + 0.3 * Math.sin(t * 3.4);
      drawRadialGlow(
        bCtx,
        TANK_X * sx,
        yOff(getSurfaceY(TANK_X) - 18),
        14 * sx,
        FIXED_PALETTE.sprout,
        capGlowAlpha(0.24 * pulse, 0.35)
      );
    }

    // 9. ドット回収時の垂直方向・加算ライトピラー
    for (const lp of simulation.lightPillars) {
      const lifeRatio = Math.max(0, lp.life / lp.maxLife);
      const height = (22 + (1 - lifeRatio) * 28) * sy;
      const alpha = capGlowAlpha(0.35 * lifeRatio, 0.35);
      const basePy = yOff(lp.baseY);
      const grad = bCtx.createLinearGradient(0, basePy, 0, basePy - height);
      grad.addColorStop(0, hexToRgba(lp.color, alpha));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      bCtx.fillStyle = grad;
      const pillarW = Math.max(1.5, 2.2 * sx);
      bCtx.fillRect(lp.x * sx - pillarW / 2, basePy - height, pillarW, height);

      drawRadialGlow(
        bCtx,
        lp.x * sx,
        basePy,
        7 * sx,
        lp.color,
        capGlowAlpha(0.28 * lifeRatio, 0.35)
      );
    }

    // 10. 宇宙船上空のホログラム投影光錐＆円盤グロー
    const shipTopY = getSurfaceY(SHIP_X) - 13;
    const coneGrad = bCtx.createLinearGradient(0, yOff(shipTopY), 0, yOff(HOLO_Y));
    coneGrad.addColorStop(0, hexToRgba(FIXED_PALETTE.uiCyanAlt, capGlowAlpha(0.20, 0.35)));
    coneGrad.addColorStop(1, 'rgba(0,0,0,0)');
    bCtx.fillStyle = coneGrad;
    bCtx.beginPath();
    bCtx.moveTo((SHIP_X - 3) * sx, yOff(shipTopY));
    bCtx.lineTo((SHIP_X + 3) * sx, yOff(shipTopY));
    bCtx.lineTo((HOLO_X + 16) * sx, yOff(HOLO_Y));
    bCtx.lineTo((HOLO_X - 16) * sx, yOff(HOLO_Y));
    bCtx.closePath();
    bCtx.fill();

    const holoReadyPulse = planet.greeningPercent >= 100 ? 0.78 + 0.22 * Math.sin(t * 4.0) : 1;
    drawRadialGlow(
      bCtx,
      HOLO_X * sx,
      yOff(HOLO_Y),
      19 * sx,
      FIXED_PALETTE.uiCyanAlt,
      capGlowAlpha(0.22 * holoReadyPulse, 0.35)
    );

    // 11. 中央大型タイマー & 左側エネルギーカウンタの控えめブルーム
    const timerGlowColor = phase === 'break' ? FIXED_PALETTE.sprout : FIXED_PALETTE.uiCyan;
    const timerGlowAlpha = capGlowAlpha(status === 'paused' ? 0.12 : 0.15, 0.35);
    const digitOffsets = [-34, -14, 14, 34];
    for (const dx of digitOffsets) {
      drawRadialGlow(
        bCtx,
        (TIMER_CENTER_X + dx) * sx,
        yOff(TIMER_CENTER_Y),
        16 * sx,
        timerGlowColor,
        timerGlowAlpha
      );
    }

    drawRadialGlow(
      bCtx,
      (COUNTER_LEFT_X + 18) * sx,
      yOff(COUNTER_Y + 2),
      14 * sx,
      FIXED_PALETTE.uiCyan,
      capGlowAlpha(0.15, 0.35)
    );

    // 12. 100%達成時の宇宙船点灯・開花・花火グロー
    if (planet.greeningPercent >= 100) {
      const shipPulse = 0.75 + 0.25 * Math.sin(t * 3.2);
      drawRadialGlow(
        bCtx,
        SHIP_X * sx,
        yOff(getSurfaceY(SHIP_X) - 6),
        15 * sx,
        FIXED_PALETTE.windowLight,
        capGlowAlpha(0.24 * shipPulse, 0.35)
      );
      drawRadialGlow(
        bCtx,
        64 * sx,
        yOff(getSurfaceY(64) - 9),
        8 * sx,
        FIXED_PALETTE.windowLight,
        capGlowAlpha(0.18, 0.35)
      );
      for (const fw of simulation.fireworks) {
        for (let i = 0; i < fw.particles.length; i += 2) {
          const p = fw.particles[i];
          drawRadialGlow(
            bCtx,
            p.x * sx,
            yOff(p.y),
            6 * sx,
            p.color,
            capGlowAlpha(0.24 * Math.max(0, p.life / p.maxLife), 0.35)
          );
        }
      }
    }

    bCtx.restore();

    // オフスクリーンバッファ（1/3解像度）上でガウシアンぼかしを適用
    const blurCtx = this.blurBloomCtx;
    blurCtx.save();
    blurCtx.clearRect(0, 0, bloomW, bloomH);
    if ('filter' in blurCtx) {
      blurCtx.filter = 'blur(2px)';
    }
    blurCtx.drawImage(this.rawBloomCanvas, 0, 0, bloomW, bloomH);
    if ('filter' in blurCtx) {
      blurCtx.filter = 'none';
    }
    blurCtx.restore();

    // 表示用 Glow Canvas へ滑らかに拡大合成
    displayCtx.save();
    displayCtx.clearRect(0, 0, glowW, glowH);
    displayCtx.imageSmoothingEnabled = true;
    displayCtx.drawImage(this.blurBloomCanvas, 0, 0, glowW, glowH);
    displayCtx.restore();
  }
}

function drawStarHaloGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  alpha: number
): void {
  if (radius <= 0 || alpha <= 0) return;
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, hexToRgba(FIXED_PALETTE.starCrossCore, alpha));
  grad.addColorStop(0.35, hexToRgba(FIXED_PALETTE.starHaloMid, alpha * 0.85));
  grad.addColorStop(0.72, hexToRgba(FIXED_PALETTE.starHaloOuter, alpha * 0.45));
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawRadialGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  hexColor: string,
  alpha: number
): void {
  if (radius <= 0 || alpha <= 0) return;
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, hexToRgba(hexColor, alpha));
  grad.addColorStop(0.5, hexToRgba(hexColor, alpha * 0.4));
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}
