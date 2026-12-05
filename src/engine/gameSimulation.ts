import { FIXED_PALETTE } from '../constants/palette';
import type {
  FallenDot,
  PlanetState,
  PomodoroPhase,
  SurfaceObject,
  SurfaceObjectKind,
  TimerStatus,
} from '../types/game';
import {
  CANNON_X,
  LOGICAL_WIDTH,
  SHIP_X,
  TANK_X,
  getSurfaceY,
} from './planetSurface';

export interface CometEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  lockedOn: boolean;
  lockTimer: number;
}

export interface LaserEntity {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
}

export interface SparkEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface SmokeEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
}

export interface FallingParticleEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  dest: 'tank' | 'surface';
  hue: 'cyan' | 'sprout' | 'warm';
}

export interface LightPillarEntity {
  x: number;
  baseY: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface FireworkBurst {
  particles: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    color: string;
    life: number;
    maxLife: number;
  }[];
}

export interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

export interface DraggedDot {
  id: string;
  originX: number;
  originY: number;
  x: number;
  y: number;
  hue: 'cyan' | 'sprout' | 'warm';
}

export interface SimulationCallbacks {
  onLaserFire: () => void;
  onCometImpact: () => void;
  onCollectDot: (dotId: string, newObject: SurfaceObject | null, greeningDelta: number, comboIndex: number) => void;
  onGreenerInject: (newObject: SurfaceObject | null) => void;
  onToggleCannon: () => void;
  onTravelNextPlanet: () => void;
  onOpenMenu: () => void;
}

// 100% 祝祭花火VFX専用パレット（#FF00AA はここにのみ許可）
const FIREWORK_COLORS = [
  FIXED_PALETTE.celebrationMagenta,
  FIXED_PALETTE.uiCyan,
  FIXED_PALETTE.windowLight,
  FIXED_PALETTE.sprout,
];

export class GameSimulation {
  comets: CometEntity[] = [];
  lasers: LaserEntity[] = [];
  sparks: SparkEntity[] = [];
  smokes: SmokeEntity[] = [];
  fallingParticles: FallingParticleEntity[] = [];
  lightPillars: LightPillarEntity[] = [];
  fireworks: FireworkBurst[] = [];
  shootingStars: ShootingStar[] = [];
  draggedDots: DraggedDot[] = [];

  elapsedTime = 0;
  cannonAngle = -Math.PI / 2;
  cannonFlash = 0;
  tankRipple = 0;
  warpFlash = 0;

  greenerHolding = false;
  greenerHoldTime = 0;
  fireHolding = false;
  firePointerX = 90;
  firePointerY = 80;

  private nextId = 1;
  private cometSpawnTimer = 1.2;
  private shootingStarTimer = 4.0;
  private fireworkTimer = 0;
  private dragCombo = 0;
  private greenerInjectTimer = 0;
  private greenerParticleTimer = 0;
  private manualFireCooldown = 0;
  private pendingSurfaceDots: FallenDot[] = [];

  /**
   * 軌道・演出シミュレーションを1フレーム進める
   */
  update(
    dt: number,
    phase: PomodoroPhase,
    status: TimerStatus,
    fastTestMode: boolean,
    planet: PlanetState,
    callbacks: SimulationCallbacks,
    onDotsSpawned: (dots: FallenDot[]) => void
  ): void {
    const safeDt = Math.min(dt, 0.1);
    this.elapsedTime += safeDt;

    if (this.cannonFlash > 0) this.cannonFlash = Math.max(0, this.cannonFlash - safeDt * 3.5);
    if (this.tankRipple > 0) this.tankRipple = Math.max(0, this.tankRipple - safeDt * 2.2);
    if (this.warpFlash > 0) this.warpFlash = Math.max(0, this.warpFlash - safeDt * 1.8);
    if (this.manualFireCooldown > 0) {
      this.manualFireCooldown = Math.max(0, this.manualFireCooldown - safeDt);
    }

    // グリーナー長押し注入（§3: 長押し中のみ連続注入）
    if (this.greenerHolding) {
      this.greenerHoldTime += safeDt;
      if (this.greenerHoldTime >= 0.22) {
        this.tankRipple = 1.0;
        this.greenerParticleTimer += safeDt;
        if (this.greenerParticleTimer >= 0.12) {
          this.greenerParticleTimer = 0;
          this.sparks.push({
            x: TANK_X + (Math.random() - 0.5) * 6,
            y: getSurfaceY(TANK_X) - 26,
            vx: 10 + Math.random() * 24,
            vy: -14 - Math.random() * 14,
            color: Math.random() > 0.4 ? FIXED_PALETTE.sprout : FIXED_PALETTE.greenBright,
            life: 0.45,
            maxLife: 0.45,
          });
        }
        this.greenerInjectTimer += safeDt;
        if (this.greenerInjectTimer >= 0.45) {
          this.greenerInjectTimer = 0;
          if (planet.greeningPercent < 100) {
            const rx = 14 + Math.random() * (LOGICAL_WIDTH - 28);
            const newObj =
              planet.objects.length < 60
                ? this.createSurfaceObjectAt(rx, planet.greeningPercent, planet.objects.length)
                : null;
            callbacks.onGreenerInject(newObj);
          }
        }
      }
    }

    // 流れ星（静かなアクセント）
    this.shootingStarTimer -= safeDt;
    if (this.shootingStarTimer <= 0) {
      this.shootingStarTimer = 6 + Math.random() * 8;
      this.shootingStars.push({
        x: 15 + Math.random() * 140,
        y: 18 + Math.random() * 75,
        vx: (Math.random() > 0.5 ? 1 : -1) * (42 + Math.random() * 24),
        vy: 14 + Math.random() * 12,
        life: 0.45,
        maxLife: 0.45,
      });
    }

    // Focus 稼働中は彗星をスポーンし、リユース砲で自動ロックオン＆レーザー迎撃
    if (phase === 'focus' && status === 'running') {
      this.cometSpawnTimer -= safeDt;
      if (this.cometSpawnTimer <= 0) {
        this.cometSpawnTimer = fastTestMode ? 1.15 : 4.2;
        this.spawnComet();
      }
    }

    // 彗星移動と自動迎撃
    const cannonY = getSurfaceY(CANNON_X) - 7;
    let targetComet: CometEntity | null = null;
    for (const c of this.comets) {
      c.x += c.vx * safeDt;
      c.y += c.vy * safeDt;
      if (!targetComet && c.y > 24 && c.y < 185 && c.x > 12 && c.x < LOGICAL_WIDTH - 12) {
        targetComet = c;
      }
    }

    if (this.fireHolding) {
      // プレイヤーが上空を長押し中はポインタ方向・最寄り彗星へ連射
      let aimX = this.firePointerX;
      let aimY = this.firePointerY;
      let manualTarget: CometEntity | null = null;
      let bestDist = Infinity;
      for (const c of this.comets) {
        const d = Math.hypot(c.x - this.firePointerX, c.y - this.firePointerY);
        if (d < bestDist) {
          bestDist = d;
          manualTarget = c;
        }
      }
      if (manualTarget) {
        aimX = manualTarget.x;
        aimY = manualTarget.y;
      }
      const desiredAngle = Math.atan2(aimY - cannonY, aimX - CANNON_X);
      this.cannonAngle += (desiredAngle - this.cannonAngle) * Math.min(1, safeDt * 14);

      if (this.manualFireCooldown <= 0) {
        this.manualFireCooldown = 0.42;
        if (manualTarget && bestDist < 55) {
          this.fireLaserAt(manualTarget, planet.fallenDots.length, callbacks);
        } else {
          this.fireManualLaserToward(aimX, aimY, callbacks);
        }
      }
    } else if (targetComet && phase === 'focus' && status === 'running') {
      const desiredAngle = Math.atan2(targetComet.y - cannonY, targetComet.x - CANNON_X);
      this.cannonAngle += (desiredAngle - this.cannonAngle) * Math.min(1, safeDt * 8);
      targetComet.lockedOn = true;
      targetComet.lockTimer += safeDt;

      const lockDuration = fastTestMode ? 0.35 : 0.65;
      if (targetComet.lockTimer >= lockDuration) {
        this.fireLaserAt(targetComet, planet.fallenDots.length, callbacks);
      }
    } else {
      // 待機時は真上向きへゆっくり戻す
      this.cannonAngle += (-Math.PI / 2 - this.cannonAngle) * Math.min(1, safeDt * 3);
    }

    // 画面外や撃墜済み彗星を除去
    this.comets = this.comets.filter(
      (c) => !c.lockedOn || c.lockTimer < (fastTestMode ? 0.36 : 0.66)
    );
    this.comets = this.comets.filter(
      (c) => c.x > -24 && c.x < LOGICAL_WIDTH + 24 && c.y < getSurfaceY(CANNON_X) - 10
    );

    // レーザー・火花・煙・落下粒子・光柱更新
    for (const l of this.lasers) l.life -= safeDt;
    this.lasers = this.lasers.filter((l) => l.life > 0);

    for (const s of this.sparks) {
      s.x += s.vx * safeDt;
      s.y += s.vy * safeDt;
      s.vy += 40 * safeDt;
      s.life -= safeDt;
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);

    for (const sm of this.smokes) {
      sm.x += sm.vx * safeDt;
      sm.y += sm.vy * safeDt;
      sm.life -= safeDt;
    }
    this.smokes = this.smokes.filter((sm) => sm.life > 0);

    const remainingFalling: FallingParticleEntity[] = [];
    for (const fp of this.fallingParticles) {
      const dx = fp.targetX - fp.x;
      const dy = fp.targetY - fp.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 4) {
        if (fp.dest === 'tank') {
          this.tankRipple = 1.0;
        } else {
          this.pendingSurfaceDots.push({
            id: `dot_${Date.now()}_${this.nextId++}`,
            x: Math.round(fp.targetX),
            y: Math.round(fp.targetY),
            hue: fp.hue,
            phase: Math.random() * Math.PI * 2,
          });
        }
      } else {
        const speed = 78;
        fp.vx += ((dx / dist) * speed - fp.vx) * Math.min(1, safeDt * 5);
        fp.vy += ((dy / dist) * speed - fp.vy) * Math.min(1, safeDt * 5);
        fp.x += fp.vx * safeDt;
        fp.y += fp.vy * safeDt;
        remainingFalling.push(fp);
      }
    }
    this.fallingParticles = remainingFalling;

    if (this.pendingSurfaceDots.length > 0) {
      const spawned = this.pendingSurfaceDots.splice(0, this.pendingSurfaceDots.length);
      onDotsSpawned(spawned);
    }

    for (const lp of this.lightPillars) lp.life -= safeDt;
    this.lightPillars = this.lightPillars.filter((lp) => lp.life > 0);

    for (const ss of this.shootingStars) {
      ss.x += ss.vx * safeDt;
      ss.y += ss.vy * safeDt;
      ss.life -= safeDt;
    }
    this.shootingStars = this.shootingStars.filter((ss) => ss.life > 0);

    // 緑化率100%到達時の祝祭花火
    if (planet.greeningPercent >= 100) {
      this.fireworkTimer -= safeDt;
      if (this.fireworkTimer <= 0 && this.fireworks.length < 3) {
        this.fireworkTimer = 1.1 + Math.random() * 1.2;
        this.spawnFirework();
      }
    }

    for (const fw of this.fireworks) {
      for (const p of fw.particles) {
        p.x += p.vx * safeDt;
        p.y += p.vy * safeDt;
        p.vy += 28 * safeDt;
        p.life -= safeDt;
      }
      fw.particles = fw.particles.filter((p) => p.life > 0);
    }
    this.fireworks = this.fireworks.filter((fw) => fw.particles.length > 0);
  }

  /**
   * Focus 完了時：タンクから地表への注入演出と花火起動（100%時）
   */
  triggerFocusInjection(newGreeningPercent: number): void {
    const tankTopY = getSurfaceY(TANK_X) - 18;
    for (let i = 0; i < 8; i++) {
      const targetX = 18 + Math.random() * (LOGICAL_WIDTH - 36);
      const targetY = getSurfaceY(targetX) - 1;
      this.fallingParticles.push({
        x: TANK_X,
        y: tankTopY,
        vx: (Math.random() - 0.5) * 35,
        vy: -25 - Math.random() * 20,
        targetX,
        targetY,
        dest: 'surface',
        hue: i % 2 === 0 ? 'sprout' : 'warm',
      });
    }
    if (newGreeningPercent >= 100) {
      this.spawnFirework();
      this.spawnFirework();
    }
  }

  triggerWarpFlash(): void {
    this.warpFlash = 1.0;
    this.comets = [];
    this.lasers = [];
    this.fireworks = [];
    this.fallingParticles = [];
    this.draggedDots = [];
  }

  // --- 直接操作ジェスチャー（green-the-planet-uiux §3 準拠） ---

  beginGreenerHold(): void {
    this.greenerHolding = true;
    this.greenerHoldTime = 0;
    this.greenerInjectTimer = 0.25;
    this.greenerParticleTimer = 0;
  }

  endGreenerHold(): void {
    this.greenerHolding = false;
    this.greenerHoldTime = 0;
    this.greenerInjectTimer = 0;
  }

  beginFireHold(
    lx: number,
    ly: number,
    planet: PlanetState,
    callbacks: SimulationCallbacks
  ): void {
    this.fireHolding = true;
    this.firePointerX = lx;
    this.firePointerY = ly;

    const cannonY = getSurfaceY(CANNON_X) - 7;
    this.cannonAngle = Math.atan2(ly - cannonY, lx - CANNON_X);

    // タップ／押下直後に即座に1発撃つ
    if (this.manualFireCooldown <= 0) {
      this.manualFireCooldown = 0.42;
      let manualTarget: CometEntity | null = null;
      let bestDist = 42;
      for (const c of this.comets) {
        const d = Math.hypot(c.x - lx, c.y - ly);
        if (d < bestDist) {
          bestDist = d;
          manualTarget = c;
        }
      }
      if (manualTarget) {
        this.fireLaserAt(manualTarget, planet.fallenDots.length, callbacks);
      } else {
        this.fireManualLaserToward(lx, ly, callbacks);
      }
    }
  }

  moveFireHold(lx: number, ly: number): void {
    this.firePointerX = lx;
    this.firePointerY = ly;
  }

  endFireHold(): void {
    this.fireHolding = false;
  }

  /**
   * 緩やかなグラブ半径内の落下ドットをピックアップする
   */
  pickupDotsNear(lx: number, ly: number, grabRadiusLogical: number, planet: PlanetState): number {
    let added = 0;
    for (const dot of planet.fallenDots) {
      if (this.draggedDots.some((d) => d.id === dot.id)) continue;
      if (Math.hypot(dot.x - lx, dot.y - ly) <= grabRadiusLogical) {
        this.draggedDots.push({
          id: dot.id,
          originX: dot.x,
          originY: dot.y,
          x: lx,
          y: ly,
          hue: dot.hue,
        });
        added += 1;
      }
    }
    return added;
  }

  /**
   * ドラッグ回収の追従と右宇宙船への納品判定
   */
  moveDragCollect(
    lx: number,
    ly: number,
    grabRadiusLogical: number,
    planet: PlanetState,
    callbacks: SimulationCallbacks
  ): void {
    this.pickupDotsNear(lx, ly, grabRadiusLogical, planet);
    this.draggedDots.forEach((d, idx) => {
      d.x = lx + ((idx % 3) - 1) * 2;
      d.y = ly - Math.floor(idx / 3) * 2;
    });

    // 右宇宙船エリアへドラッグ到達したら一括回収
    if (
      this.draggedDots.length > 0 &&
      lx >= SHIP_X - 28 &&
      ly >= getSurfaceY(SHIP_X) - 40
    ) {
      this.deliverDraggedDots(planet, callbacks);
    }
  }

  /**
   * ドラッグ終了時：宇宙船方向スワイプまたは短タップなら回収、それ以外は地表へ戻す（ゼロペナルティ）
   */
  endDragCollect(
    lx: number,
    isTapOrRightSwipe: boolean,
    planet: PlanetState,
    callbacks: SimulationCallbacks
  ): void {
    if (this.draggedDots.length > 0) {
      const movedRight = this.draggedDots.some((d) => lx > d.originX + 12);
      if (isTapOrRightSwipe || movedRight || lx >= SHIP_X - 28) {
        this.deliverDraggedDots(planet, callbacks);
      }
    }
    this.draggedDots = [];
    this.dragCombo = 0;
  }

  triggerCannonToggle(callbacks: SimulationCallbacks): void {
    this.cannonFlash = 1.0;
    callbacks.onToggleCannon();
  }

  triggerHologramDeparture(callbacks: SimulationCallbacks): void {
    callbacks.onTravelNextPlanet();
  }

  triggerSpaceshipMenu(callbacks: SimulationCallbacks): void {
    callbacks.onOpenMenu();
  }

  private deliverDraggedDots(planet: PlanetState, callbacks: SimulationCallbacks): void {
    const items = this.draggedDots.splice(0, this.draggedDots.length);
    for (const item of items) {
      this.lightPillars.push({
        x: item.originX,
        baseY: item.originY,
        life: 0.45,
        maxLife: 0.45,
        color:
          item.hue === 'sprout'
            ? FIXED_PALETTE.sprout
            : item.hue === 'warm'
              ? FIXED_PALETTE.windowLight
              : FIXED_PALETTE.uiCyan,
      });

      const newObj =
        planet.objects.length < 60
          ? this.createSurfaceObjectAt(item.originX, planet.greeningPercent, planet.objects.length)
          : null;

      callbacks.onCollectDot(item.id, newObj, 1, this.dragCombo);
      this.dragCombo += 1;
    }
  }

  private fireManualLaserToward(
    targetX: number,
    targetY: number,
    callbacks: SimulationCallbacks
  ): void {
    const cannonY = getSurfaceY(CANNON_X) - 7;
    const dx = targetX - CANNON_X;
    const dy = targetY - cannonY;
    const len = Math.max(1, Math.hypot(dx, dy));
    const ux = dx / len;
    const uy = dy / len;
    const startX = CANNON_X + ux * 10;
    const startY = cannonY + uy * 10;
    const beamLen = Math.max(len + 24, 90);

    this.lasers.push({
      x1: startX,
      y1: startY,
      x2: startX + ux * beamLen,
      y2: startY + uy * beamLen,
      life: 0.22,
      maxLife: 0.22,
    });
    this.cannonFlash = 0.6;
    callbacks.onLaserFire();
  }

  private createSurfaceObjectAt(
    x: number,
    greeningPercent: number,
    existingCount: number
  ): SurfaceObject {
    const clampedX = Math.max(10, Math.min(LOGICAL_WIDTH - 10, x));
    const sy = getSurfaceY(clampedX);
    const offsetY = sy + Math.floor(Math.random() * 14);

    let kind: SurfaceObjectKind = 'sprout';
    const roll = Math.random();
    if (greeningPercent >= 55 && roll < 0.22) {
      kind = 'alien';
    } else if (greeningPercent >= 30 && roll < 0.5) {
      kind = 'tree';
    } else if (roll < 0.72) {
      kind = 'sprout';
    } else {
      kind = 'light';
    }

    return {
      id: `obj_${Date.now()}_${existingCount}_${this.nextId++}`,
      kind,
      x: clampedX,
      y: offsetY,
      baseX: clampedX,
      variant: Math.floor(Math.random() * 6),
      phaseOffset: Math.floor(Math.random() * 4),
    };
  }

  private spawnComet(): void {
    const fromLeft = Math.random() > 0.5;
    const x = fromLeft ? -8 : LOGICAL_WIDTH + 8;
    const y = 28 + Math.random() * 78;
    const vx = (fromLeft ? 1 : -1) * (16 + Math.random() * 14);
    const vy = 8 + Math.random() * 10;
    this.comets.push({
      id: this.nextId++,
      x,
      y,
      vx,
      vy,
      radius: 3 + Math.floor(Math.random() * 2),
      lockedOn: false,
      lockTimer: 0,
    });
  }

  private fireLaserAt(
    comet: CometEntity,
    currentSurfaceDots: number,
    callbacks: SimulationCallbacks
  ): void {
    const cannonTopX = CANNON_X + Math.cos(this.cannonAngle) * 10;
    const cannonTopY = getSurfaceY(CANNON_X) - 7 + Math.sin(this.cannonAngle) * 10;

    // 貫通ビーム感のためターゲットの少し先まで延長
    const dx = comet.x - cannonTopX;
    const dy = comet.y - cannonTopY;
    const len = Math.max(1, Math.hypot(dx, dy));
    const extend = 22;

    this.lasers.push({
      x1: cannonTopX,
      y1: cannonTopY,
      x2: comet.x + (dx / len) * extend,
      y2: comet.y + (dy / len) * extend,
      life: 0.22,
      maxLife: 0.22,
    });

    callbacks.onLaserFire();
    callbacks.onCometImpact();

    // 火花（白〜黄〜オレンジ）
    const sparkColors = ['#FFFFFF', FIXED_PALETTE.cometFlameCore, FIXED_PALETTE.cometFlameEdge];
    for (let i = 0; i < 10; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 18 + Math.random() * 38;
      this.sparks.push({
        x: comet.x,
        y: comet.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color: sparkColors[i % sparkColors.length],
        life: 0.35 + Math.random() * 0.2,
        maxLife: 0.55,
      });
    }

    // 青灰色の煙 (#2B4047)
    for (let i = 0; i < 4; i++) {
      this.smokes.push({
        x: comet.x + (Math.random() - 0.5) * 8,
        y: comet.y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 10,
        vy: -4 - Math.random() * 8,
        radius: 2 + Math.floor(Math.random() * 3),
        life: 0.55,
        maxLife: 0.55,
      });
    }

    // 左タンクへ向かうエネルギー粒子
    const tankTargetY = getSurfaceY(TANK_X) - 16;
    for (let i = 0; i < 2; i++) {
      this.fallingParticles.push({
        x: comet.x,
        y: comet.y,
        vx: (Math.random() - 0.5) * 30,
        vy: 15 + Math.random() * 15,
        targetX: TANK_X,
        targetY: tankTargetY,
        dest: 'tank',
        hue: 'cyan',
      });
    }

    // 一部のエネルギーは地表へ落ちてタップ回収ドットになる（上限12個）
    if (currentSurfaceDots < 12 && Math.random() < 0.55) {
      const dropX = 16 + Math.random() * (LOGICAL_WIDTH - 32);
      this.fallingParticles.push({
        x: comet.x,
        y: comet.y,
        vx: (Math.random() - 0.5) * 20,
        vy: 18,
        targetX: dropX,
        targetY: getSurfaceY(dropX) + Math.floor(Math.random() * 8),
        dest: 'surface',
        hue: Math.random() > 0.4 ? 'sprout' : 'warm',
      });
    }

    // 彗星を除去リスト対象に
    this.comets = this.comets.filter((c) => c.id !== comet.id);
  }

  private spawnFirework(): void {
    const cx = 26 + Math.random() * (LOGICAL_WIDTH - 52);
    const cy = 44 + Math.random() * 84;
    const baseColor = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
    const particles = [];
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + Math.random() * 0.2;
      const spd = 22 + Math.random() * 26;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color: i % 3 === 0 ? '#FFFFFF' : baseColor,
        life: 0.9 + Math.random() * 0.35,
        maxLife: 1.25,
      });
    }
    this.fireworks.push({ particles });
  }
}
