import { useCallback, useState } from 'react';
import { GameViewport } from './components/GameViewport';
import { SettingsModal } from './components/SettingsModal';
import { usePomodoroGame } from './hooks/usePomodoroGame';
import { useViewportLayout } from './hooks/useViewportLayout';

export function App() {
  const [modalOpen, setModalOpen] = useState(false);
  const layout = useViewportLayout();
  const isDualScreen = layout.mode !== 'single' && layout.secondaryRect !== null;

  const handleOpenMenu = useCallback(() => {
    setModalOpen((prev) => (isDualScreen ? !prev : true));
  }, [isDualScreen]);

  const {
    phase,
    status,
    remainingMs,
    totalDurationMs,
    sessionProgress,
    planet,
    discoveredPlanets,
    totalFocusSeconds,
    settings,
    wakeLockSupported,
    hasNewDiscovery,
    simulationRef,
    simulationCallbacks,
    appendFallenDots,
    unlockAudio,
    resetSession,
    switchPhase,
    updateSettings,
    travelToNextPlanet,
    markDiscoveriesSeen,
  } = usePomodoroGame(handleOpenMenu);

  // 左側 .E カウンタ表示用の導出エネルギー値（既存データ構造は変更しない）
  const currentFocusElapsedSec =
    phase === 'focus' ? Math.max(0, totalDurationMs - remainingMs) / 1000 : 0;
  const energyValue = Math.floor(
    (totalFocusSeconds + currentFocusElapsedSec) * 10 + planet.objects.length * 25
  );

  return (
    <main className="app-shell">
      {isDualScreen ? (
        /* デュアルスクリーン／折りたたみ端末: ヒンジを跨がないよう primaryRect 内に配置 */
        <div
          style={{
            position: 'fixed',
            left: `${layout.primaryRect.left}px`,
            top: `${layout.primaryRect.top}px`,
            width: `${layout.primaryRect.width}px`,
            height: `${layout.primaryRect.height}px`,
            paddingTop: 'env(safe-area-inset-top)',
            paddingBottom: 'env(safe-area-inset-bottom)',
            paddingLeft: 'env(safe-area-inset-left)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          <GameViewport
            planet={planet}
            phase={phase}
            status={status}
            remainingMs={remainingMs}
            sessionProgress={sessionProgress}
            energyValue={energyValue}
            fastTestMode={settings.fastTestMode}
            simulationRef={simulationRef}
            simulationCallbacks={simulationCallbacks}
            onDotsSpawned={appendFallenDots}
            onUnlockAudio={unlockAudio}
          />
        </div>
      ) : (
        <GameViewport
          planet={planet}
          phase={phase}
          status={status}
          remainingMs={remainingMs}
          sessionProgress={sessionProgress}
          energyValue={energyValue}
          fastTestMode={settings.fastTestMode}
          simulationRef={simulationRef}
          simulationCallbacks={simulationCallbacks}
          onDotsSpawned={appendFallenDots}
          onUnlockAudio={unlockAudio}
        />
      )}

      <SettingsModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        layoutMode={layout.mode}
        secondaryRect={layout.secondaryRect}
        phase={phase}
        settings={settings}
        wakeLockSupported={wakeLockSupported}
        planet={planet}
        discoveredPlanets={discoveredPlanets}
        totalFocusSeconds={totalFocusSeconds}
        energyValue={energyValue}
        hasNewDiscovery={hasNewDiscovery}
        onUpdateSettings={updateSettings}
        onResetSession={resetSession}
        onSwitchPhase={switchPhase}
        onTravelNextPlanet={travelToNextPlanet}
        onViewStarmap={markDiscoveriesSeen}
      />
    </main>
  );
}

export default App;
