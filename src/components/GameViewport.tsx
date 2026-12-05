import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { renderBasePass } from '../engine/baseRenderer';
import type { GameSimulation, SimulationCallbacks } from '../engine/gameSimulation';
import { GlowRenderer } from '../engine/glowRenderer';
import {
  CANNON_X,
  HOLO_X,
  HOLO_Y,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  SHIP_X,
  TANK_X,
  buildPlanetSurfaceData,
  getSurfaceY,
} from '../engine/planetSurface';
import type { FallenDot, PlanetState, PomodoroPhase, TimerStatus } from '../types/game';
import { computeOptimalViewportSize } from '../utils/scaling';

interface GameViewportProps {
  planet: PlanetState;
  phase: PomodoroPhase;
  status: TimerStatus;
  remainingMs: number;
  sessionProgress: number;
  energyValue: number;
  fastTestMode: boolean;
  simulationRef: React.MutableRefObject<GameSimulation | null>;
  simulationCallbacks: SimulationCallbacks;
  onDotsSpawned: (dots: FallenDot[]) => void;
  onUnlockAudio: () => void;
}

type ActiveGesture =
  | 'none'
  | 'greener-hold'
  | 'collect-drag'
  | 'cannon-tap'
  | 'hologram-tap'
  | 'spaceship-tap'
  | 'fire-hold';

export function GameViewport(props: GameViewportProps) {
  const { planet, simulationRef, onUnlockAudio } = props;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glowCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glowRendererRef = useRef<GlowRenderer | null>(null);

  const gestureRef = useRef<{
    mode: ActiveGesture;
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
  }>({ mode: 'none', pointerId: -1, startX: 0, startY: 0, moved: false });

  const [viewportSize, setViewportSize] = useState<{
    width: number;
    height: number;
    logicalWidth: number;
    logicalHeight: number;
    topOffset: number;
    dpr: number;
  }>({
    width: 360,
    height: 640,
    logicalWidth: LOGICAL_WIDTH,
    logicalHeight: LOGICAL_HEIGHT,
    topOffset: 0,
    dpr: 1,
  });

  // 最新propsをrAFループで参照するためのref
  const latestPropsRef = useRef(props);
  latestPropsRef.current = props;

  const surfaceData = useMemo(() => buildPlanetSurfaceData(planet.seed), [planet.seed]);
  const surfaceDataRef = useRef(surfaceData);
  surfaceDataRef.current = surfaceData;

  // 9:16 最適サイズ計算（極小画面〜3x Retina〜デスクトップまで見切れゼロ＆物理整数倍優先）
  useEffect(() => {
    const updateSize = () => {
      const el = containerRef.current;
      const availW = el ? el.clientWidth : window.innerWidth;
      const availH = el ? el.clientHeight : window.innerHeight;
      const realDpr = window.devicePixelRatio || 1;
      const optimal = computeOptimalViewportSize(availW, availH, realDpr);
      setViewportSize({
        width: optimal.width,
        height: optimal.height,
        logicalWidth: optimal.logicalWidth,
        logicalHeight: optimal.logicalHeight,
        topOffset: optimal.topOffset,
        dpr: optimal.glowDpr,
      });
    };

    updateSize();
    window.addEventListener('resize', updateSize);
    window.addEventListener('orientationchange', updateSize);
    window.visualViewport?.addEventListener('resize', updateSize);
    const observer =
      typeof ResizeObserver !== 'undefined' && containerRef.current
        ? new ResizeObserver(updateSize)
        : null;
    if (observer && containerRef.current) {
      observer.observe(containerRef.current);
    }
    return () => {
      window.removeEventListener('resize', updateSize);
      window.removeEventListener('orientationchange', updateSize);
      window.visualViewport?.removeEventListener('resize', updateSize);
      observer?.disconnect();
    };
  }, []);

  const viewportSizeRef = useRef(viewportSize);
  viewportSizeRef.current = viewportSize;

  // Glow Canvas の物理解像度同期（DPR上限 2.0）
  useEffect(() => {
    const glowCanvas = glowCanvasRef.current;
    if (!glowCanvas) return;
    glowCanvas.width = Math.max(LOGICAL_WIDTH, Math.round(viewportSize.width * viewportSize.dpr));
    glowCanvas.height = Math.max(
      viewportSize.logicalHeight,
      Math.round(viewportSize.height * viewportSize.dpr)
    );
  }, [viewportSize]);

  // 2パス描画ループ
  useEffect(() => {
    if (!glowRendererRef.current) {
      glowRendererRef.current = new GlowRenderer();
    }

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const current = latestPropsRef.current;
      const sim = simulationRef.current;
      const baseCanvas = baseCanvasRef.current;
      const glowCanvas = glowCanvasRef.current;

      if (sim && baseCanvas && glowCanvas) {
        sim.update(
          dt,
          current.phase,
          current.status,
          current.fastTestMode,
          current.planet,
          current.simulationCallbacks,
          current.onDotsSpawned
        );

        const baseCtx = baseCanvas.getContext('2d');
        const vp = viewportSizeRef.current;
        if (baseCtx) {
          renderBasePass({
            ctx: baseCtx,
            planet: current.planet,
            surfaceData: surfaceDataRef.current,
            simulation: sim,
            phase: current.phase,
            status: current.status,
            remainingMs: current.remainingMs,
            sessionProgress: current.sessionProgress,
            energyValue: current.energyValue,
            logicalHeight: vp.logicalHeight,
            topOffset: vp.topOffset,
          });
        }

        glowRendererRef.current?.render({
          canvas: glowCanvas,
          planet: current.planet,
          surfaceData: surfaceDataRef.current,
          simulation: sim,
          phase: current.phase,
          status: current.status,
          sessionProgress: current.sessionProgress,
          logicalHeight: vp.logicalHeight,
          topOffset: vp.topOffset,
        });
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [simulationRef]);

  const toLogical = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const vp = viewportSizeRef.current;
    const lx = ((e.clientX - rect.left) / w) * vp.logicalWidth;
    const ly = ((e.clientY - rect.top) / h) * vp.logicalHeight - vp.topOffset;
    const cssScale = w / vp.logicalWidth;
    // green-the-planet-uiux §3: 緩やかなグラブ半径 (>= 28 CSS px)
    const grabRadiusLogical = Math.max(20, 28 / Math.max(0.5, cssScale));
    return { lx, ly, grabRadiusLogical };
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary) return;
    onUnlockAudio();
    const sim = simulationRef.current;
    if (!sim) return;

    const current = latestPropsRef.current;
    const { lx, ly, grabRadiusLogical } = toLogical(e);
    e.currentTarget.setPointerCapture(e.pointerId);

    const tankY = getSurfaceY(TANK_X);
    const cannonY = getSurfaceY(CANNON_X);
    const shipY = getSurfaceY(SHIP_X);

    // 1. 地表の落下アイテム付近 -> ドラッグ回収モード優先
    if (sim.pickupDotsNear(lx, ly, grabRadiusLogical, current.planet) > 0) {
      gestureRef.current = { mode: 'collect-drag', pointerId: e.pointerId, startX: lx, startY: ly, moved: false };
      return;
    }

    // 2. 左グリーナー -> 長押し注入モード
    if (lx >= TANK_X - 20 && lx <= TANK_X + 20 && ly >= tankY - 38 && ly <= tankY + 14) {
      sim.beginGreenerHold();
      gestureRef.current = { mode: 'greener-hold', pointerId: e.pointerId, startX: lx, startY: ly, moved: false };
      return;
    }

    // 3. 100%時のホログラム円盤 -> 次惑星出発タップ
    if (
      current.planet.greeningPercent >= 100 &&
      Math.hypot(lx - HOLO_X, ly - HOLO_Y) <= 22
    ) {
      gestureRef.current = { mode: 'hologram-tap', pointerId: e.pointerId, startX: lx, startY: ly, moved: false };
      return;
    }

    // 4. 右宇宙船 -> メニューハブタップ
    if (lx >= SHIP_X - 22 && lx <= SHIP_X + 22 && ly >= shipY - 22 && ly <= shipY + 16) {
      gestureRef.current = { mode: 'spaceship-tap', pointerId: e.pointerId, startX: lx, startY: ly, moved: false };
      return;
    }

    // 5. 中央リユース砲 -> タイマー開始/一時停止トグル
    if (lx >= CANNON_X - 22 && lx <= CANNON_X + 22 && ly >= cannonY - 24 && ly <= cannonY + 22) {
      gestureRef.current = { mode: 'cannon-tap', pointerId: e.pointerId, startX: lx, startY: ly, moved: false };
      return;
    }

    // 6. 上空・その他エリア -> タップ／長押し射撃
    sim.beginFireHold(lx, ly, current.planet, current.simulationCallbacks);
    gestureRef.current = { mode: 'fire-hold', pointerId: e.pointerId, startX: lx, startY: ly, moved: false };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (g.mode === 'none' || g.pointerId !== e.pointerId) return;
    const sim = simulationRef.current;
    if (!sim) return;

    const current = latestPropsRef.current;
    const { lx, ly, grabRadiusLogical } = toLogical(e);
    if (Math.hypot(lx - g.startX, ly - g.startY) > 6) {
      g.moved = true;
    }

    if (g.mode === 'collect-drag') {
      sim.moveDragCollect(lx, ly, grabRadiusLogical, current.planet, current.simulationCallbacks);
    } else if (g.mode === 'fire-hold') {
      sim.moveFireHold(lx, ly);
    } else if (g.mode === 'greener-hold') {
      const tankY = getSurfaceY(TANK_X);
      if (Math.hypot(lx - TANK_X, ly - (tankY - 16)) > 34) {
        sim.endGreenerHold();
        g.mode = 'none';
      }
    }
  };

  const handlePointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (g.mode === 'none' || g.pointerId !== e.pointerId) return;
    const sim = simulationRef.current;
    const current = latestPropsRef.current;
    const { lx } = toLogical(e);

    if (sim) {
      if (g.mode === 'greener-hold') {
        sim.endGreenerHold();
      } else if (g.mode === 'fire-hold') {
        sim.endFireHold();
      } else if (g.mode === 'collect-drag') {
        sim.endDragCollect(lx, !g.moved, current.planet, current.simulationCallbacks);
      } else if (g.mode === 'cannon-tap' && !g.moved) {
        sim.triggerCannonToggle(current.simulationCallbacks);
      } else if (g.mode === 'hologram-tap' && !g.moved) {
        sim.triggerHologramDeparture(current.simulationCallbacks);
      } else if (g.mode === 'spaceship-tap' && !g.moved) {
        sim.triggerSpaceshipMenu(current.simulationCallbacks);
      }
    }

    gestureRef.current = { mode: 'none', pointerId: -1, startX: 0, startY: 0, moved: false };
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onContextMenu={(e) => e.preventDefault()}
        style={{
          position: 'relative',
          width: `${viewportSize.width}px`,
          height: `${viewportSize.height}px`,
          cursor: 'pointer',
          touchAction: 'none',
        }}
      >
        <canvas
          ref={baseCanvasRef}
          width={viewportSize.logicalWidth}
          height={viewportSize.logicalHeight}
          className="pixel-canvas"
          style={{
            width: '100%',
            height: '100%',
          }}
        />
        <canvas ref={glowCanvasRef} className="glow-canvas" />
      </div>
    </div>
  );
}
