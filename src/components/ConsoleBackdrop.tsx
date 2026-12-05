import { useEffect, useRef } from 'react';
import { CONSOLE_PALETTE, FIXED_PALETTE, capGlowAlpha } from '../constants/palette';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../engine/planetSurface';

interface WalkerState {
  x: number;
  dir: 1 | -1;
  pauseTimer: number;
  stepTimer: number;
  frame: number;
}

/**
 * 宇宙船内部の物理コンソール室（2パス描画・フルブリード対応）
 * - Base Canvas (180 x logicalHeight, imageSmoothingEnabled = false):
 *   漆黒宇宙が覗く上部配管窓、ダークティール端末筐体、双葉入り培養カプセル、3 FPS歩行キャラ
 * - Glow Canvas (1/3解像度オフスクリーンぼかし＋加算合成):
 *   宇宙窓の十字星、ニキシー管の絞ったオレンジ光、培養カプセルの輪郭黄緑光
 */
export function ConsoleBackdrop() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glowCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rawBloomRef = useRef<HTMLCanvasElement | null>(null);
  const blurBloomRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef<{ w: number; h: number; logicalH: number; dpr: number }>({
    w: 360,
    h: 640,
    logicalH: LOGICAL_HEIGHT,
    dpr: 1,
  });

  useEffect(() => {
    const syncSize = () => {
      const el = containerRef.current;
      const w = Math.max(1, el ? el.clientWidth : window.innerWidth);
      const h = Math.max(1, el ? el.clientHeight : window.innerHeight);
      const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2.0);
      const logicalH = Math.max(LOGICAL_HEIGHT, Math.round(LOGICAL_WIDTH * (h / w)));
      sizeRef.current = { w, h, logicalH, dpr };

      if (baseCanvasRef.current) {
        if (baseCanvasRef.current.width !== LOGICAL_WIDTH) baseCanvasRef.current.width = LOGICAL_WIDTH;
        if (baseCanvasRef.current.height !== logicalH) baseCanvasRef.current.height = logicalH;
      }
      if (glowCanvasRef.current) {
        const gw = Math.max(LOGICAL_WIDTH, Math.round(w * dpr));
        const gh = Math.max(logicalH, Math.round(h * dpr));
        if (glowCanvasRef.current.width !== gw) glowCanvasRef.current.width = gw;
        if (glowCanvasRef.current.height !== gh) glowCanvasRef.current.height = gh;
      }
    };

    syncSize();
    const obs =
      typeof ResizeObserver !== 'undefined' && containerRef.current
        ? new ResizeObserver(syncSize)
        : null;
    if (obs && containerRef.current) obs.observe(containerRef.current);
    window.addEventListener('resize', syncSize);

    if (!rawBloomRef.current) rawBloomRef.current = document.createElement('canvas');
    if (!blurBloomRef.current) blurBloomRef.current = document.createElement('canvas');

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const walkers: [WalkerState, WalkerState] = [
      { x: 56, dir: 1, pauseTimer: 0, stepTimer: 0, frame: 0 },
      { x: 118, dir: -1, pauseTimer: 0.8, stepTimer: 0, frame: 0 },
    ];

    const renderFrame = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      // 低フレームレート (3 FPS) で歩く2頭身以下の小型キャラクター更新
      for (let i = 0; i < walkers.length; i++) {
        const w = walkers[i];
        if (w.pauseTimer > 0) {
          w.pauseTimer -= dt;
        } else {
          w.stepTimer += dt;
          if (w.stepTimer >= 0.33) {
            w.stepTimer = 0;
            w.frame = (w.frame + 1) % 2;
            w.x += w.dir * 2;
            const minX = i === 0 ? 34 : 96;
            const maxX = i === 0 ? 84 : 144;
            if (w.x <= minX) {
              w.x = minX;
              w.dir = 1;
              w.pauseTimer = 1.2;
            } else if (w.x >= maxX) {
              w.x = maxX;
              w.dir = -1;
              w.pauseTimer = 1.4;
            }
          }
        }
      }

      const { logicalH } = sizeRef.current;
      const baseCanvas = baseCanvasRef.current;
      const glowCanvas = glowCanvasRef.current;
      if (baseCanvas) {
        const ctx = baseCanvas.getContext('2d');
        if (ctx) {
          drawConsoleBase(ctx, logicalH, elapsed, walkers);
        }
      }
      if (glowCanvas && rawBloomRef.current && blurBloomRef.current) {
        drawConsoleGlow(
          glowCanvas,
          rawBloomRef.current,
          blurBloomRef.current,
          logicalH,
          elapsed
        );
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncSize);
      obs?.disconnect();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    >
      <canvas
        ref={baseCanvasRef}
        width={LOGICAL_WIDTH}
        height={LOGICAL_HEIGHT}
        className="pixel-canvas"
        style={{ width: '100%', height: '100%' }}
      />
      <canvas ref={glowCanvasRef} className="glow-canvas" />
    </div>
  );
}

const WINDOW_STARS = [
  { x: 26, y: 12, cross: false },
  { x: 52, y: 20, cross: true },
  { x: 84, y: 10, cross: false },
  { x: 112, y: 18, cross: false },
  { x: 138, y: 11, cross: true },
  { x: 164, y: 22, cross: false },
  { x: 68, y: 28, cross: false },
  { x: 124, y: 28, cross: false },
];

function drawConsoleBase(
  ctx: CanvasRenderingContext2D,
  logicalH: number,
  elapsed: number,
  walkers: [WalkerState, WalkerState]
): void {
  ctx.imageSmoothingEnabled = false;
  const lowFps = Math.floor(elapsed * 3);
  const floorTop = logicalH - 54;
  const casingTop = 58;
  const casingBottom = floorTop;

  // 1. 艦内壁ベース（ダークスレート／ダークティール #060B10 〜 #0F1B22）
  ctx.fillStyle = CONSOLE_PALETTE.wallDark;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, logicalH);

  // 艦内壁パネル段調（#0F1B22）
  ctx.fillStyle = CONSOLE_PALETTE.wallMid;
  ctx.fillRect(0, 44, LOGICAL_WIDTH, floorTop - 44);
  ctx.fillStyle = CONSOLE_PALETTE.wallDark;
  ctx.fillRect(20, 44, 140, floorTop - 44);

  // 2. 艦内上部：漆黒宇宙 (#010101) とドット星・十字星が覗く吹き抜け宇宙窓
  ctx.fillStyle = FIXED_PALETTE.deepSpace;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, 42);
  ctx.fillStyle = FIXED_PALETTE.topBandStart;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, 10);
  ctx.fillStyle = FIXED_PALETTE.topBandMid;
  ctx.fillRect(0, 10, LOGICAL_WIDTH, 8);

  for (let i = 0; i < WINDOW_STARS.length; i++) {
    const s = WINDOW_STARS[i];
    ctx.fillStyle = FIXED_PALETTE.starCrossCore;
    ctx.fillRect(s.x, s.y, 1, 1);
    if (s.cross && Math.floor(elapsed * 1.6 + i) % 2 === 0) {
      ctx.fillStyle = FIXED_PALETTE.laserCore;
      ctx.fillRect(s.x - 1, s.y, 1, 1);
      ctx.fillRect(s.x + 1, s.y, 1, 1);
      ctx.fillRect(s.x, s.y - 1, 1, 1);
      ctx.fillRect(s.x, s.y + 1, 1, 1);
    }
  }

  // ダークグレー／ティール配管パイプ群（アウトラインレス＋1pxハイライト）
  ctx.fillStyle = CONSOLE_PALETTE.pipeDark;
  ctx.fillRect(0, 20, LOGICAL_WIDTH, 6);
  ctx.fillRect(14, 0, 7, 46);
  ctx.fillRect(159, 0, 7, 46);
  ctx.fillStyle = CONSOLE_PALETTE.pipeMid;
  ctx.fillRect(0, 21, LOGICAL_WIDTH, 3);
  ctx.fillRect(15, 0, 4, 44);
  ctx.fillRect(160, 0, 4, 44);
  ctx.fillStyle = CONSOLE_PALETTE.pipeLight;
  ctx.fillRect(0, 21, LOGICAL_WIDTH, 1);
  ctx.fillRect(15, 0, 1, 42);
  ctx.fillRect(160, 0, 1, 42);

  // ニキシー管台座
  ctx.fillStyle = CONSOLE_PALETTE.pipeDark;
  ctx.fillRect(26, 36, 128, 17);
  ctx.fillStyle = CONSOLE_PALETTE.pipeMid;
  ctx.fillRect(28, 37, 124, 2);

  // 3. 中央の端末筐体フレーム（#19383C / #2B4047、アウトラインレス＋#45767A・#27F4FF 1pxリムライト）
  const casingH = Math.max(160, casingBottom - casingTop);
  drawSteppedRect(ctx, 14, casingTop, 152, casingH, CONSOLE_PALETTE.casingShadow);
  drawSteppedRect(ctx, 15, casingTop + 1, 150, casingH - 3, CONSOLE_PALETTE.casingBody);
  ctx.fillStyle = CONSOLE_PALETTE.casingHighlight;
  ctx.fillRect(18, casingTop + 2, 144, 4);
  // 右エッジ 1px シアンリムライト (#27F4FF)
  ctx.fillStyle = CONSOLE_PALETTE.casingRim;
  ctx.fillRect(164, casingTop + 6, 1, casingH - 18);

  // 4. 左右のガラス製培養カプセル（メイン画面と同一の双葉＋気泡＋1px白ハイライト＋青リム）
  const capsuleY = Math.round(casingTop + casingH * 0.42);
  drawBioCapsule(ctx, 2, capsuleY, lowFps, elapsed);
  drawBioCapsule(ctx, 162, capsuleY, lowFps + 1, elapsed + 1.4);

  // 5. 下部ダークティール床面（最下端までシームレス延長）
  ctx.fillStyle = CONSOLE_PALETTE.floorSlate;
  ctx.fillRect(0, floorTop, LOGICAL_WIDTH, logicalH - floorTop);
  ctx.fillStyle = CONSOLE_PALETTE.floorDark;
  ctx.fillRect(0, floorTop + 26, LOGICAL_WIDTH, Math.max(0, logicalH - (floorTop + 26)));
  ctx.fillStyle = CONSOLE_PALETTE.casingShadow;
  for (let x = 22; x < 158; x += 4) {
    ctx.fillRect(x, floorTop + 3, 2, 1);
  }

  // 6. 歩き回る2頭身以下の小型ドットキャラクター（3 FPS、アウトラインレス＋1pxリムライト）
  const walkerY = floorTop + 24;
  drawFloorWalker(ctx, Math.round(walkers[0].x), walkerY, 'blue', walkers[0].frame, walkers[0].pauseTimer > 0);
  drawFloorWalker(ctx, Math.round(walkers[1].x), walkerY + 2, 'green', walkers[1].frame, walkers[1].pauseTimer > 0);
}

function drawBioCapsule(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  frame: number,
  elapsed: number
): void {
  const w = 16;
  const h = 54;
  // 上下金属キャップ（#19383C / #2B4047 / #45767A）
  ctx.fillStyle = CONSOLE_PALETTE.casingShadow;
  ctx.fillRect(x, y, w, 6);
  ctx.fillRect(x, y + h - 6, w, 6);
  ctx.fillStyle = CONSOLE_PALETTE.casingHighlight;
  ctx.fillRect(x + 1, y + 1, w - 4, 2);
  ctx.fillRect(x + 1, y + h - 5, w - 4, 2);

  // ガラス容器内（#010101背景 + #1C8146/#31A672液体）
  ctx.fillStyle = FIXED_PALETTE.deepSpace;
  ctx.fillRect(x + 1, y + 6, w - 2, h - 12);
  ctx.fillStyle = FIXED_PALETTE.tankLiquidDark;
  ctx.fillRect(x + 2, y + 10, w - 4, h - 17);
  ctx.fillStyle = FIXED_PALETTE.tankLiquidLight;
  ctx.fillRect(x + 2, y + 10, w - 4, 2);

  // 内部の双葉（#1C8146 -> #31A672 -> #92F260）
  const sway = frame % 2 === 1 ? 1 : 0;
  const cx = x + 7;
  const cy = y + 34;
  ctx.fillStyle = FIXED_PALETTE.tankLiquidDark;
  ctx.fillRect(cx, cy - 6, 1, 8);
  ctx.fillStyle = FIXED_PALETTE.tankLiquidLight;
  ctx.fillRect(cx, cy - 8, 1, 2);
  ctx.fillStyle = FIXED_PALETTE.sprout;
  ctx.fillRect(cx - 3 + sway, cy - 10, 3, 2);
  ctx.fillRect(cx + 1 + sway, cy - 11, 3, 2);

  // 気泡ドット
  const bubbleY = y + 14 + Math.floor((elapsed * 6) % 24);
  ctx.fillStyle = FIXED_PALETTE.sprout;
  ctx.fillRect(x + 5, bubbleY, 1, 1);

  // ガラス左1px白ハイライト & 右1px青リムライト
  ctx.fillStyle = FIXED_PALETTE.starCrossCore;
  ctx.fillRect(x + 2, y + 8, 1, h - 16);
  ctx.fillStyle = FIXED_PALETTE.tankRimBlue;
  ctx.fillRect(x + w - 2, y + 7, 1, h - 14);
}

function drawFloorWalker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  variant: 'blue' | 'green',
  frame: number,
  paused: boolean
): void {
  const body = variant === 'blue' ? FIXED_PALETTE.uiCyan : FIXED_PALETTE.sprout;
  const shade = variant === 'blue' ? FIXED_PALETTE.hologramFaceAlt : FIXED_PALETTE.tankLiquidDark;
  const eye = variant === 'blue' ? FIXED_PALETTE.lockOnRed : FIXED_PALETTE.greenShadow;
  const hop = !paused && frame % 2 === 1 ? -1 : 0;
  const py = y + hop;

  // 床の影反射
  ctx.fillStyle = CONSOLE_PALETTE.floorDark;
  ctx.fillRect(x - 2, y + 2, 6, 2);

  // アンテナ & 2頭身ボディ（アウトラインレス）
  ctx.fillStyle = body;
  ctx.fillRect(x - 1, py - 5, 1, 1);
  ctx.fillRect(x + 2, py - 5, 1, 1);
  ctx.fillRect(x - 2, py - 4, 6, 4);
  ctx.fillStyle = shade;
  ctx.fillRect(x - 2, py - 1, 6, 1);

  // 右縁 1px リムライト
  ctx.fillStyle = FIXED_PALETTE.starCrossCore;
  ctx.fillRect(x + 3, py - 4, 1, 2);

  // 目
  ctx.fillStyle = eye;
  ctx.fillRect(x - 1, py - 3, 1, 1);
  ctx.fillRect(x + 2, py - 3, 1, 1);

  // 足
  ctx.fillStyle = shade;
  if (paused || frame % 2 === 0) {
    ctx.fillRect(x - 2, py, 1, 1);
    ctx.fillRect(x + 3, py, 1, 1);
  } else {
    ctx.fillRect(x - 1, py, 1, 1);
    ctx.fillRect(x + 2, py, 1, 1);
  }
}

function drawSteppedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(x + 2, y, w - 4, h);
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillRect(x, y + 2, w, h - 4);
}

function drawConsoleGlow(
  displayCanvas: HTMLCanvasElement,
  rawCanvas: HTMLCanvasElement,
  blurCanvas: HTMLCanvasElement,
  logicalH: number,
  elapsed: number
): void {
  const displayCtx = displayCanvas.getContext('2d');
  const rawCtx = rawCanvas.getContext('2d');
  const blurCtx = blurCanvas.getContext('2d');
  if (!displayCtx || !rawCtx || !blurCtx) return;

  const glowW = displayCanvas.width;
  const glowH = displayCanvas.height;
  const bloomW = Math.max(90, Math.round(glowW / 3));
  const bloomH = Math.max(160, Math.round(glowH / 3));
  if (rawCanvas.width !== bloomW || rawCanvas.height !== bloomH) {
    rawCanvas.width = bloomW;
    rawCanvas.height = bloomH;
    blurCanvas.width = bloomW;
    blurCanvas.height = bloomH;
  }

  const sx = bloomW / LOGICAL_WIDTH;
  const sy = bloomH / logicalH;
  const floorTop = logicalH - 54;
  const casingH = Math.max(160, floorTop - 58);
  const capsuleCenterY = 58 + casingH * 0.42 + 27;

  rawCtx.save();
  rawCtx.globalCompositeOperation = 'source-over';
  rawCtx.clearRect(0, 0, bloomW, bloomH);
  rawCtx.globalCompositeOperation = 'lighter';

  // 上部宇宙窓の十字星グロー
  for (let i = 0; i < WINDOW_STARS.length; i++) {
    const s = WINDOW_STARS[i];
    if (!s.cross || Math.floor(elapsed * 1.6 + i) % 2 !== 0) continue;
    drawGlow(rawCtx, s.x * sx, s.y * sy, 5.5 * sx, FIXED_PALETTE.starHaloMid, capGlowAlpha(0.28, 0.35));
    drawGlow(rawCtx, s.x * sx, s.y * sy, 2.2 * sx, FIXED_PALETTE.starCrossCore, capGlowAlpha(0.24, 0.35));
  }

  // ニキシー管の絞ったオレンジ光（数字周囲のみ品良く光る程度）
  drawGlow(rawCtx, 90 * sx, 44 * sy, 22 * sx, CONSOLE_PALETTE.nixieGlow, capGlowAlpha(0.16, 0.35));

  // 左右培養カプセルの輪郭に沿った控えめな黄緑グロー
  const pulse = 0.85 + 0.15 * Math.sin(elapsed * 2.5);
  drawGlow(rawCtx, 10 * sx, capsuleCenterY * sy, 19 * sx, CONSOLE_PALETTE.tubeGlow, capGlowAlpha(0.22 * pulse, 0.35));
  drawGlow(rawCtx, 170 * sx, capsuleCenterY * sy, 19 * sx, CONSOLE_PALETTE.tubeGlow, capGlowAlpha(0.22 * pulse, 0.35));

  // 青画面外周のごく微弱な漏れ光
  drawGlow(rawCtx, 90 * sx, (58 + casingH * 0.45) * sy, 56 * sx, CONSOLE_PALETTE.screenBg, capGlowAlpha(0.15, 0.35));

  rawCtx.restore();

  blurCtx.save();
  blurCtx.clearRect(0, 0, bloomW, bloomH);
  if ('filter' in blurCtx) blurCtx.filter = 'blur(2px)';
  blurCtx.drawImage(rawCanvas, 0, 0, bloomW, bloomH);
  if ('filter' in blurCtx) blurCtx.filter = 'none';
  blurCtx.restore();

  displayCtx.save();
  displayCtx.clearRect(0, 0, glowW, glowH);
  displayCtx.imageSmoothingEnabled = true;
  displayCtx.drawImage(blurCanvas, 0, 0, glowW, glowH);
  displayCtx.restore();
}

function drawGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  hex: string,
  alpha: number
): void {
  if (r <= 0 || alpha <= 0) return;
  const clean = hex.replace('#', '');
  const cr = parseInt(clean.slice(0, 2), 16);
  const cg = parseInt(clean.slice(2, 4), 16);
  const cb = parseInt(clean.slice(4, 6), 16);
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, `rgba(${cr},${cg},${cb},${alpha.toFixed(3)})`);
  grad.addColorStop(0.5, `rgba(${cr},${cg},${cb},${(alpha * 0.4).toFixed(3)})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
