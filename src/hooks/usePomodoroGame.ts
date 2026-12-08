import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LofiAudioEngine } from '../audio/lofiAudio';
import { GameSimulation, type SimulationCallbacks } from '../engine/gameSimulation';
import { getSurfaceY } from '../engine/planetSurface';
import type {
  AppSettings,
  DiscoveredPlanet,
  FallenDot,
  PersistedState,
  PlanetState,
  PomodoroPhase,
  SurfaceObject,
  TimerStatus,
} from '../types/game';
import { createNextPlanetState } from '../utils/prng';
import { loadPersistedState, savePersistedState } from '../utils/storage';
import { WakeLockController, isWakeLockSupported } from '../utils/wakeLock';
import type { WorkerInboundMessage, WorkerOutboundMessage } from '../workers/timerWorker';

function getPhaseDurationMs(phase: PomodoroPhase, settings: AppSettings): number {
  if (settings.fastTestMode) {
    return 10 * 1000;
  }
  const minutes = phase === 'focus' ? settings.focusMinutes : settings.breakMinutes;
  return minutes * 60 * 1000;
}

export function usePomodoroGame(onOpenMenu?: () => void) {
  const initial = useMemo(() => loadPersistedState(), []);

  const onOpenMenuRef = useRef(onOpenMenu);
  onOpenMenuRef.current = onOpenMenu;

  const [planet, setPlanet] = useState<PlanetState>(initial.currentPlanet);
  const [discoveredPlanets, setDiscoveredPlanets] = useState<DiscoveredPlanet[]>(
    initial.discoveredPlanets
  );
  const [totalFocusSeconds, setTotalFocusSeconds] = useState<number>(initial.totalFocusSeconds);
  const [settings, setSettings] = useState<AppSettings>(initial.settings);

  const [phase, setPhase] = useState<PomodoroPhase>('focus');
  const [status, setStatus] = useState<TimerStatus>('idle');
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    getPhaseDurationMs('focus', initial.settings)
  );

  const audioRef = useRef<LofiAudioEngine | null>(null);
  if (!audioRef.current) {
    audioRef.current = new LofiAudioEngine();
  }

  const wakeLockRef = useRef<WakeLockController | null>(null);
  if (!wakeLockRef.current) {
    wakeLockRef.current = new WakeLockController();
  }

  const simulationRef = useRef<GameSimulation | null>(null);
  if (!simulationRef.current) {
    simulationRef.current = new GameSimulation();
  }

  const workerRef = useRef<Worker | null>(null);
  const targetEndTimeRef = useRef<number>(0);

  // 最新状態への参照を保つ（WorkerコールバックやrAF内で古いクロージャを防ぐ）
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const statusRef = useRef(status);
  statusRef.current = status;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const planetRef = useRef(planet);
  planetRef.current = planet;

  // 永続化保存
  useEffect(() => {
    const state: PersistedState = {
      version: 1,
      currentPlanet: planet,
      discoveredPlanets,
      totalFocusSeconds,
      settings,
    };
    savePersistedState(state);
  }, [planet, discoveredPlanets, totalFocusSeconds, settings]);

  // 初回ユーザー操作時に AudioContext を即座にアンロック（非動作中ホワイトノイズ開始のため）
  useEffect(() => {
    const handleFirstGesture = () => {
      audioRef.current?.unlock();
    };
    window.addEventListener('pointerdown', handleFirstGesture, { once: true, capture: true });
    window.addEventListener('keydown', handleFirstGesture, { once: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture, { capture: true });
      window.removeEventListener('keydown', handleFirstGesture, { capture: true });
    };
  }, []);

  // 音量・環境音・稼働状態の同期
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.setVolume(settings.volume);
    audio.setAmbientEnabled(settings.ambientEnabled);
    audio.setRunning(status === 'running');
  }, [settings.volume, settings.ambientEnabled, status]);

  // Wake Lock 同期（Focus稼働中かつ設定ON時のみ有効化）
  useEffect(() => {
    const wl = wakeLockRef.current;
    if (!wl) return;
    const shouldKeepAwake = settings.wakeLockEnabled && phase === 'focus' && status === 'running';
    void wl.sync(shouldKeepAwake);
  }, [settings.wakeLockEnabled, phase, status]);

  // 星図リストの現在惑星データを同期するヘルパー
  const syncDiscoveredEntry = useCallback((updatedPlanet: PlanetState) => {
    setDiscoveredPlanets((prev) => {
      const idx = prev.findIndex((p) => p.seed === updatedPlanet.seed);
      if (idx === -1) {
        return [
          {
            seed: updatedPlanet.seed,
            name: updatedPlanet.name,
            biomeId: updatedPlanet.biomeId,
            greeningPercent: updatedPlanet.greeningPercent,
            discoveredAt: Date.now(),
            completedAt: updatedPlanet.completedAt,
            isNew: true,
          },
          ...prev,
        ];
      }
      const next = [...prev];
      next[idx] = {
        ...next[idx],
        greeningPercent: updatedPlanet.greeningPercent,
        completedAt: updatedPlanet.completedAt ?? next[idx].completedAt,
      };
      return next;
    });
  }, []);

  // フェーズ完了処理
  const handlePhaseComplete = useCallback(() => {
    const currentPhase = phaseRef.current;
    const currentSettings = settingsRef.current;
    const audio = audioRef.current;

    if (currentPhase === 'focus') {
      const focusSec = currentSettings.fastTestMode ? 10 : currentSettings.focusMinutes * 60;
      setTotalFocusSeconds((prev) => prev + focusSec);

      const currentP = planetRef.current;
      const gain = currentSettings.fastTestMode ? 34 : 20;
      const nextPercent = Math.min(100, currentP.greeningPercent + gain);
      const justCompleted100 = currentP.greeningPercent < 100 && nextPercent >= 100;

      // Focus完了時の自動ボーナス双葉・ライト配置
      const bonusObjects: SurfaceObject[] = [];
      const autoCount = nextPercent >= 100 ? 4 : 2;
      for (let i = 0; i < autoCount; i++) {
        if (currentP.objects.length + bonusObjects.length >= 60) break;
        const rx = 14 + Math.floor(Math.random() * 152);
        const sy = getSurfaceY(rx);
        bonusObjects.push({
          id: `auto_${Date.now()}_${i}`,
          kind: i % 2 === 0 ? 'sprout' : 'light',
          x: rx,
          y: sy + Math.floor(Math.random() * 14),
          baseX: rx,
          variant: i,
          phaseOffset: i,
        });
      }

      const nextPlanet: PlanetState = {
        ...currentP,
        greeningPercent: nextPercent,
        objects: [...currentP.objects, ...bonusObjects],
        completedAt: justCompleted100 ? Date.now() : currentP.completedAt,
      };
      setPlanet(nextPlanet);
      syncDiscoveredEntry(nextPlanet);

      simulationRef.current?.triggerFocusInjection(nextPercent);
      audio?.playPhaseComplete(justCompleted100 ? 'complete100' : 'focus');

      // 自動的に Break フェーズへ移行して開始
      const breakDuration = getPhaseDurationMs('break', currentSettings);
      const nextEnd = Date.now() + breakDuration;
      targetEndTimeRef.current = nextEnd;
      setPhase('break');
      setRemainingMs(breakDuration);
      setStatus('running');
      workerRef.current?.postMessage({ type: 'START', targetEndTime: nextEnd } satisfies WorkerInboundMessage);
    } else {
      audio?.playPhaseComplete('break');
      const focusDuration = getPhaseDurationMs('focus', currentSettings);
      setPhase('focus');
      setRemainingMs(focusDuration);
      setStatus('idle');
      targetEndTimeRef.current = 0;
    }
  }, [syncDiscoveredEntry]);

  // Web Worker 初期化とタブ復帰時の SYNC
  useEffect(() => {
    const worker = new Worker(new URL('../workers/timerWorker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<WorkerOutboundMessage>) => {
      const msg = event.data;
      if (msg.type === 'TICK') {
        setRemainingMs(msg.remainingMs);
      } else if (msg.type === 'COMPLETE') {
        setRemainingMs(0);
        handlePhaseComplete();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (statusRef.current === 'running' && targetEndTimeRef.current > 0) {
          worker.postMessage({
            type: 'SYNC',
            targetEndTime: targetEndTimeRef.current,
          } satisfies WorkerInboundMessage);
          const shouldWake =
            settingsRef.current.wakeLockEnabled && phaseRef.current === 'focus';
          void wakeLockRef.current?.sync(shouldWake);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      worker.postMessage({ type: 'STOP' } satisfies WorkerInboundMessage);
      worker.terminate();
      workerRef.current = null;
    };
  }, [handlePhaseComplete]);

  // 開始 / 一時停止トグル（中断ペナルティなし）
  const toggleTimer = useCallback(() => {
    audioRef.current?.unlock();
    const worker = workerRef.current;

    if (statusRef.current === 'running') {
      const now = Date.now();
      const left = Math.max(0, targetEndTimeRef.current - now);
      setRemainingMs(left);
      setStatus('paused');
      worker?.postMessage({ type: 'STOP' } satisfies WorkerInboundMessage);
      audioRef.current?.playCannonToggle(false);
    } else {
      const duration = remainingMs > 0 ? remainingMs : getPhaseDurationMs(phaseRef.current, settingsRef.current);
      const nextEnd = Date.now() + duration;
      targetEndTimeRef.current = nextEnd;
      setStatus('running');
      worker?.postMessage({ type: 'START', targetEndTime: nextEnd } satisfies WorkerInboundMessage);
      audioRef.current?.playCannonToggle(true);
    }
  }, [remainingMs]);

  const resetSession = useCallback(() => {
    workerRef.current?.postMessage({ type: 'STOP' } satisfies WorkerInboundMessage);
    targetEndTimeRef.current = 0;
    setStatus('idle');
    setRemainingMs(getPhaseDurationMs(phaseRef.current, settingsRef.current));
  }, []);

  const switchPhase = useCallback((nextPhase: PomodoroPhase) => {
    workerRef.current?.postMessage({ type: 'STOP' } satisfies WorkerInboundMessage);
    targetEndTimeRef.current = 0;
    setStatus('idle');
    setPhase(nextPhase);
    setRemainingMs(getPhaseDurationMs(nextPhase, settingsRef.current));
  }, []);

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      if (statusRef.current === 'idle') {
        setRemainingMs(getPhaseDurationMs(phaseRef.current, next));
      }
      return next;
    });
  }, []);

  const travelToNextPlanet = useCallback(() => {
    audioRef.current?.unlock();
    const nextPlanet = createNextPlanetState(planetRef.current.biomeId);
    setPlanet(nextPlanet);
    syncDiscoveredEntry(nextPlanet);
    simulationRef.current?.triggerWarpFlash();
    audioRef.current?.playPhaseComplete('focus');
  }, [syncDiscoveredEntry]);

  const markDiscoveriesSeen = useCallback(() => {
    setDiscoveredPlanets((prev) =>
      prev.some((p) => p.isNew) ? prev.map((p) => ({ ...p, isNew: false })) : prev
    );
  }, []);

  const appendFallenDots = useCallback((dots: FallenDot[]) => {
    if (dots.length === 0) return;
    setPlanet((prev) => {
      const merged = [...prev.fallenDots, ...dots].slice(-12);
      return { ...prev, fallenDots: merged };
    });
  }, []);

  const simulationCallbacks: SimulationCallbacks = useMemo(
    () => ({
      onLaserFire: () => {
        audioRef.current?.playLaser();
      },
      onCometImpact: () => {
        audioRef.current?.playImpact();
      },
      onCollectDot: (dotId, newObject, greeningDelta, comboIndex) => {
        audioRef.current?.playCollect(comboIndex);
        setPlanet((prev) => {
          const nextPercent = Math.min(100, prev.greeningPercent + greeningDelta);
          const justCompleted100 = prev.greeningPercent < 100 && nextPercent >= 100;
          const nextPlanet: PlanetState = {
            ...prev,
            greeningPercent: nextPercent,
            fallenDots: prev.fallenDots.filter((d) => d.id !== dotId),
            objects: newObject ? [...prev.objects, newObject] : prev.objects,
            completedAt: justCompleted100 ? Date.now() : prev.completedAt,
          };
          syncDiscoveredEntry(nextPlanet);
          if (justCompleted100) {
            simulationRef.current?.triggerFocusInjection(100);
            audioRef.current?.playPhaseComplete('complete100');
          }
          return nextPlanet;
        });
      },
      onGreenerInject: (newObject) => {
        audioRef.current?.playInjectPulse();
        setPlanet((prev) => {
          const nextPercent = Math.min(100, prev.greeningPercent + 1);
          const justCompleted100 = prev.greeningPercent < 100 && nextPercent >= 100;
          const nextPlanet: PlanetState = {
            ...prev,
            greeningPercent: nextPercent,
            objects: newObject && prev.objects.length < 60 ? [...prev.objects, newObject] : prev.objects,
            completedAt: justCompleted100 ? Date.now() : prev.completedAt,
          };
          syncDiscoveredEntry(nextPlanet);
          if (justCompleted100) {
            simulationRef.current?.triggerFocusInjection(100);
            audioRef.current?.playPhaseComplete('complete100');
          }
          return nextPlanet;
        });
      },
      onToggleCannon: () => {
        toggleTimer();
      },
      onTravelNextPlanet: () => {
        travelToNextPlanet();
      },
      onOpenMenu: () => {
        onOpenMenuRef.current?.();
      },
    }),
    [syncDiscoveredEntry, toggleTimer, travelToNextPlanet]
  );

  const unlockAudio = useCallback(() => {
    audioRef.current?.unlock();
  }, []);

  const totalDurationMs = getPhaseDurationMs(phase, settings);
  const sessionProgress =
    totalDurationMs > 0 ? Math.max(0, Math.min(1, 1 - remainingMs / totalDurationMs)) : 0;

  const hasNewDiscovery = discoveredPlanets.some((p) => p.isNew);

  return {
    phase,
    status,
    remainingMs,
    totalDurationMs,
    sessionProgress,
    planet,
    discoveredPlanets,
    totalFocusSeconds,
    settings,
    wakeLockSupported: isWakeLockSupported(),
    hasNewDiscovery,
    simulationRef,
    simulationCallbacks,
    appendFallenDots,
    unlockAudio,
    toggleTimer,
    resetSession,
    switchPhase,
    updateSettings,
    travelToNextPlanet,
    markDiscoveriesSeen,
  };
}
