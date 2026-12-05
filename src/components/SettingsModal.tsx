import { useEffect, useState, type ReactNode } from 'react';
import { CONSOLE_PALETTE, FIXED_PALETTE, getPlanetPalette } from '../constants/palette';
import type { LayoutMode, ViewportRect } from '../hooks/useViewportLayout';
import type { AppSettings, DiscoveredPlanet, PlanetState, PomodoroPhase } from '../types/game';
import { ConsoleBackdrop } from './ConsoleBackdrop';
import { IconBackArrow, IconRadar, IconRecordPlanet, IconTools } from './ConsoleIcons';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  layoutMode: LayoutMode;
  secondaryRect: ViewportRect | null;
  phase: PomodoroPhase;
  settings: AppSettings;
  wakeLockSupported: boolean;
  planet: PlanetState;
  discoveredPlanets: DiscoveredPlanet[];
  totalFocusSeconds: number;
  energyValue: number;
  hasNewDiscovery: boolean;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onResetSession: () => void;
  onSwitchPhase: (next: PomodoroPhase) => void;
  onTravelNextPlanet: () => void;
  onViewStarmap: () => void;
}

const VOLUME_STEPS = [0, 0.25, 0.5, 0.65, 0.85, 1.0];

function formatNixieDigits(energy: number): string[] {
  const digits = String(Math.max(0, Math.floor(energy))).padStart(12, '0').slice(-12);
  return [
    digits.slice(0, 3),
    digits.slice(3, 6),
    digits.slice(6, 9),
    digits.slice(9, 12),
  ];
}

export function SettingsModal({
  isOpen,
  onClose,
  layoutMode,
  secondaryRect,
  phase,
  settings,
  wakeLockSupported,
  planet,
  discoveredPlanets,
  totalFocusSeconds,
  energyValue,
  hasNewDiscovery,
  onUpdateSettings,
  onResetSession,
  onSwitchPhase,
  onTravelNextPlanet,
  onViewStarmap,
}: SettingsModalProps) {
  const [tab, setTab] = useState<'settings' | 'starmap'>('settings');

  // Escape キーで閉じる
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isDualScreen = layoutMode !== 'single' && secondaryRect !== null;

  const openStarmapTab = () => {
    setTab('starmap');
    onViewStarmap();
  };

  const cycleVolume = () => {
    const idx = VOLUME_STEPS.findIndex((v) => Math.abs(v - settings.volume) < 0.06);
    const next = VOLUME_STEPS[(idx + 1) % VOLUME_STEPS.length];
    onUpdateSettings({ volume: next });
  };

  const totalMinutes = Math.floor(totalFocusSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const formattedTotal = hours > 0 ? `${hours}時間 ${mins}分` : `${mins}分`;

  const nixieGroups = formatNixieDigits(energyValue);
  const marqueeMessage =
    tab === 'settings'
      ? 'ここでは、タイマーや音響など色んな設定ができます。　・　左下の緑ボタンで観測画面へ戻ります。　・　'
      : `これまでに開拓した惑星の星図を確認できます（現在 ${planet.name}・緑化率 ${planet.greeningPercent}%）。　・　`;

  const filledSegments = Math.round(settings.volume * 10);

  return (
    <div
      onClick={isDualScreen ? undefined : onClose}
      style={
        isDualScreen && secondaryRect
          ? {
              position: 'fixed',
              left: `${secondaryRect.left}px`,
              top: `${secondaryRect.top}px`,
              width: `${secondaryRect.width}px`,
              height: `${secondaryRect.height}px`,
              zIndex: 50,
              backgroundColor: FIXED_PALETTE.deepSpace,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }
          : {
              position: 'fixed',
              inset: 0,
              zIndex: 50,
              backgroundColor: FIXED_PALETTE.deepSpace,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }
      }
    >
      {/* フルブリード Flexbox 物理コンソール室（上下黒帯なし、border-radius 不使用） */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '480px',
          height: '100%',
          overflow: 'hidden',
          backgroundColor: CONSOLE_PALETTE.wallDark,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          paddingTop: 'max(10px, env(safe-area-inset-top))',
          paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
          paddingLeft: 'env(safe-area-inset-left)',
          paddingRight: 'env(safe-area-inset-right)',
        }}
      >
        {/* 2パス・ピクセルアート物理背景 */}
        <ConsoleBackdrop />

        {/* 1. 上部バー（コンパクト）：ニキシー管オレンジ発光カウンタ */}
        <div
          style={{
            position: 'relative',
            zIndex: 2,
            width: '100%',
            paddingTop: '30px',
            paddingBottom: '8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
            {nixieGroups.map((grp, gi) => (
              <div key={gi} style={{ display: 'flex', alignItems: 'center', gap: '1px' }}>
                {grp.split('').map((ch, ci) => (
                  <span
                    key={ci}
                    className="console-nixie-font"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '14px',
                      height: '20px',
                      backgroundColor: CONSOLE_PALETTE.nixieBg,
                      border: `1px solid ${CONSOLE_PALETTE.nixieTubeBorder}`,
                      fontSize: '14px',
                      fontWeight: 400,
                      color: CONSOLE_PALETTE.nixieOrange,
                      textShadow: `0 0 3px rgba(255, 103, 0, 0.72)`,
                    }}
                  >
                    {ch}
                  </span>
                ))}
                <span
                  className="console-nixie-font"
                  style={{
                    fontSize: '12px',
                    fontWeight: 400,
                    color: CONSOLE_PALETTE.nixieOrange,
                    textShadow: `0 0 3px rgba(255, 103, 0, 0.72)`,
                    padding: '0 1px',
                  }}
                >
                  {gi < 3 ? ',' : '.'}
                </span>
              </div>
            ))}
            <span
              className="console-nixie-font"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '14px',
                height: '20px',
                backgroundColor: CONSOLE_PALETTE.nixieBg,
                border: `1px solid ${CONSOLE_PALETTE.nixieTubeBorder}`,
                fontSize: '13px',
                fontWeight: 400,
                color: CONSOLE_PALETTE.nixieOrange,
                textShadow: `0 0 3px rgba(255, 103, 0, 0.72)`,
              }}
            >
              E
            </span>
          </div>
        </div>

        {/* 2. 中央：階段状角丸のコバルトブルー液晶画面（Flexboxで縦領域を最大限確保） */}
        <div
          style={{
            position: 'relative',
            zIndex: 2,
            flex: 1,
            minHeight: 0,
            width: '100%',
            padding: '4px 32px 6px',
            display: 'flex',
          }}
        >
          <div
            className="pixel-step-2"
            style={{
              width: '100%',
              height: '100%',
              backgroundColor: CONSOLE_PALETTE.btnBorder,
              padding: '2px',
              display: 'flex',
            }}
          >
            <div
              className="pixel-step-2"
              style={{
                width: '100%',
                height: '100%',
                background: `linear-gradient(180deg, ${CONSOLE_PALETTE.screenBg} 0%, ${CONSOLE_PALETTE.screenBgBottom} 100%)`,
                padding: '10px 10px 6px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                overflow: 'hidden',
              }}
            >
              {/* 固定タブバー */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '8px',
                  flexShrink: 0,
                }}
              >
                <PixelButton
                  variant={tab === 'settings' ? 'selected' : 'normal'}
                  onClick={() => setTab('settings')}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <IconTools size={14} />
                    <span>設定</span>
                  </span>
                </PixelButton>
                <PixelButton
                  variant={tab === 'starmap' ? 'selected' : 'normal'}
                  onClick={openStarmapTab}
                >
                  <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <IconRadar size={14} />
                    <span>星図</span>
                    {hasNewDiscovery && (
                      <span
                        className="pixel-step-1"
                        style={{
                          padding: '1px 4px',
                          fontSize: '9px',
                          fontWeight: 700,
                          backgroundColor: FIXED_PALETTE.celebrationMagenta,
                          color: '#FFFFFF',
                        }}
                      >
                        NEW
                      </span>
                    )}
                  </span>
                </PixelButton>
              </div>

              {/* 中央スクロール領域（上端のタイトル枠が切れないよう十分な上部余白を確保） */}
              <div
                className="modal-scroll"
                style={{
                  flex: 1,
                  minHeight: 0,
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  paddingTop: '10px',
                  paddingBottom: '4px',
                  paddingRight: '2px',
                }}
              >
                {tab === 'settings' ? (
                  <>
                    {/* タイマー時間設定（Focus / Break 行が見切れない構成） */}
                    <PixelSectionBox title="タイマー時間" variant="dark">
                      <div style={rowBetweenStyle}>
                        <span className="console-text" style={{ fontSize: '12px' }}>
                          Focus
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <PixelButton
                            compact
                            onClick={() =>
                              onUpdateSettings({ focusMinutes: Math.max(1, settings.focusMinutes - 5) })
                            }
                          >
                            -5
                          </PixelButton>
                          <span
                            className="console-text"
                            style={{ minWidth: '38px', textAlign: 'center', fontSize: '13px' }}
                          >
                            {settings.focusMinutes}分
                          </span>
                          <PixelButton
                            compact
                            onClick={() =>
                              onUpdateSettings({ focusMinutes: Math.min(90, settings.focusMinutes + 5) })
                            }
                          >
                            +5
                          </PixelButton>
                        </div>
                      </div>

                      <div style={rowBetweenStyle}>
                        <span className="console-text" style={{ fontSize: '12px' }}>
                          Break
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <PixelButton
                            compact
                            onClick={() =>
                              onUpdateSettings({ breakMinutes: Math.max(1, settings.breakMinutes - 1) })
                            }
                          >
                            -1
                          </PixelButton>
                          <span
                            className="console-text"
                            style={{ minWidth: '38px', textAlign: 'center', fontSize: '13px' }}
                          >
                            {settings.breakMinutes}分
                          </span>
                          <PixelButton
                            compact
                            onClick={() =>
                              onUpdateSettings({ breakMinutes: Math.min(60, settings.breakMinutes + 1) })
                            }
                          >
                            +1
                          </PixelButton>
                        </div>
                      </div>
                    </PixelSectionBox>

                    {/* 音響 2列ボタン */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <PixelButton
                        onClick={() => onUpdateSettings({ ambientEnabled: !settings.ambientEnabled })}
                      >
                        環境音 {settings.ambientEnabled ? 'ON' : 'OFF'}
                      </PixelButton>
                      <PixelButton onClick={cycleVolume}>
                        音量 {Math.round(settings.volume * 100)}%
                      </PixelButton>
                    </div>

                    {/* 縦長ドット矩形の10セグメント音量メーター（角落ちなし） */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(10, 1fr)',
                        gap: '4px',
                        padding: '2px 0',
                      }}
                    >
                      {Array.from({ length: 10 }, (_, idx) => {
                        const active = idx < filledSegments;
                        return (
                          <button
                            key={idx}
                            type="button"
                            aria-label={`音量 ${(idx + 1) * 10}%`}
                            onClick={() => onUpdateSettings({ volume: (idx + 1) / 10 })}
                            className="pixel-btn"
                            style={{
                              height: '18px',
                              border: `1px solid ${active ? CONSOLE_PALETTE.highlightBorder : '#2B6AA8'}`,
                              boxShadow: active
                                ? `inset 0 2px 0 ${FIXED_PALETTE.starCrossCore}`
                                : 'none',
                              cursor: 'pointer',
                              backgroundColor: active
                                ? CONSOLE_PALETTE.highlightBorder
                                : CONSOLE_PALETTE.btnFill,
                              padding: 0,
                            }}
                          />
                        );
                      })}
                    </div>

                    {/* 全幅トグルボタン群 */}
                    <PixelButton
                      disabled={!wakeLockSupported}
                      onClick={() => onUpdateSettings({ wakeLockEnabled: !settings.wakeLockEnabled })}
                    >
                      {wakeLockSupported
                        ? `画面スリープ防止 ${settings.wakeLockEnabled ? 'ON' : 'OFF'}`
                        : '画面スリープ防止（非対応）'}
                    </PixelButton>

                    <PixelButton
                      onClick={() => onUpdateSettings({ fastTestMode: !settings.fastTestMode })}
                    >
                      高速テストモード（10秒） {settings.fastTestMode ? 'ON' : 'OFF'}
                    </PixelButton>

                    {/* セッション操作 2列ボタン */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                      <PixelButton
                        variant="action"
                        onClick={() => onSwitchPhase(phase === 'focus' ? 'break' : 'focus')}
                      >
                        {phase === 'focus' ? 'Breakへ切替' : 'Focusへ切替'}
                      </PixelButton>
                      <PixelButton variant="action" onClick={onResetSession}>
                        タイマーリセット
                      </PixelButton>
                    </div>
                  </>
                ) : (
                  <>
                    {/* 白ピクセル強調枠 (#E8F6FF + シアン外側glow) */}
                    <PixelSectionBox title="惑星ステータス" variant="highlight">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <IconRecordPlanet size={24} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="console-text" style={{ fontSize: '12px' }}>
                            {planet.name} ({planet.greeningPercent}%)
                          </div>
                          <div className="console-text" style={{ fontSize: '11px', opacity: 0.85 }}>
                            累計集中: {formattedTotal}
                          </div>
                        </div>
                      </div>
                      <PixelButton
                        variant="action"
                        onClick={() => {
                          onTravelNextPlanet();
                          onClose();
                        }}
                      >
                        {planet.greeningPercent >= 100
                          ? '緑化完了！次の惑星へ出発'
                          : '新しい惑星シードへ移動'}
                      </PixelButton>
                    </PixelSectionBox>

                    <PixelSectionBox title={`開拓済み星図 (${discoveredPlanets.length})`} variant="highlight">
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {discoveredPlanets.map((item) => {
                          const biome = getPlanetPalette(item.biomeId);
                          const isCurrent = item.seed === planet.seed;
                          return (
                            <div
                              key={item.seed}
                              className="pixel-step-1"
                              style={{
                                backgroundColor: isCurrent
                                  ? CONSOLE_PALETTE.darkActionBg
                                  : CONSOLE_PALETTE.btnFill,
                                padding: '6px 8px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '6px',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                <div
                                  className="pixel-step-1"
                                  style={{
                                    width: '16px',
                                    height: '16px',
                                    background: `linear-gradient(135deg, ${biome.distantBase} 0%, ${biome.barrenHighlight} 100%)`,
                                    flexShrink: 0,
                                  }}
                                />
                                <div style={{ minWidth: 0 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                    <span className="console-text" style={{ fontSize: '11px' }}>
                                      {item.name}
                                    </span>
                                    {item.isNew && (
                                      <span
                                        className="pixel-step-1"
                                        style={{
                                          padding: '0 4px',
                                          fontSize: '9px',
                                          fontWeight: 700,
                                          backgroundColor: FIXED_PALETTE.celebrationMagenta,
                                          color: '#FFFFFF',
                                        }}
                                      >
                                        NEW
                                      </span>
                                    )}
                                  </div>
                                  <div className="console-text" style={{ fontSize: '10px', opacity: 0.8 }}>
                                    {biome.label} ・ #{item.seed}
                                  </div>
                                </div>
                              </div>
                              <span className="console-text" style={{ fontSize: '12px' }}>
                                {item.greeningPercent}%
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </PixelSectionBox>
                  </>
                )}
              </div>

              {/* 固定最下部：右→左へ流れ続ける横スクロールティッカー */}
              <div
                style={{
                  width: '100%',
                  overflow: 'hidden',
                  borderTop: '1px solid rgba(232, 246, 255, 0.28)',
                  paddingTop: '4px',
                  marginTop: '4px',
                  flexShrink: 0,
                }}
              >
                <div className="console-marquee-track console-text" style={{ fontSize: '11px' }}>
                  <span>{marqueeMessage}</span>
                  <span>{marqueeMessage}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 3. 下部バー（コンパクト）：左下緑の立体「戻る」ボタン + 床歩行キャラ領域 */}
        <div
          style={{
            position: 'relative',
            zIndex: 2,
            width: '100%',
            height: '82px',
            padding: '2px 32px 0',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'flex-start',
            flexShrink: 0,
          }}
        >
          <div
            className="pixel-step-2"
            style={{
              backgroundColor: CONSOLE_PALETTE.greenNavHighlight,
              padding: '2px',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="戻る"
              className="pixel-btn pixel-step-1"
              style={{
                width: '64px',
                height: '28px',
                border: 'none',
                backgroundColor: CONSOLE_PALETTE.greenNavBg,
                boxShadow: `inset 0 -3px 0 ${CONSOLE_PALETTE.greenNavShadow}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <IconBackArrow size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 階段状角丸ピクセルボタン（border-radius 不使用） */
function PixelButton({
  children,
  onClick,
  variant = 'normal',
  compact = false,
  disabled = false,
}: {
  children: ReactNode;
  onClick: () => void;
  variant?: 'normal' | 'action' | 'selected';
  compact?: boolean;
  disabled?: boolean;
}) {
  const outerColor =
    variant === 'selected'
      ? CONSOLE_PALETTE.highlightBorder
      : variant === 'action'
        ? CONSOLE_PALETTE.darkActionBorder
        : CONSOLE_PALETTE.btnBorder;
  const innerBg =
    variant === 'normal' ? CONSOLE_PALETTE.btnFill : CONSOLE_PALETTE.darkActionBg;
  const shadowColor =
    variant === 'normal' ? CONSOLE_PALETTE.btnInnerShadow : CONSOLE_PALETTE.darkActionShadow;

  return (
    <div
      className="pixel-step-2"
      style={{
        backgroundColor: outerColor,
        padding: '2px',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className="pixel-btn pixel-step-1 console-text"
        style={{
          width: '100%',
          border: 'none',
          backgroundColor: innerBg,
          boxShadow: `inset 0 -2px 0 ${shadowColor}`,
          padding: compact ? '4px 10px' : '7px 8px',
          fontSize: '12px',
          cursor: disabled ? 'default' : 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {children}
      </button>
    </div>
  );
}

/** 階段状白ピクセル強調枠／ダーク枠セクション */
function PixelSectionBox({
  title,
  variant,
  children,
}: {
  title: string;
  variant: 'highlight' | 'dark';
  children: ReactNode;
}) {
  const borderColor =
    variant === 'highlight' ? CONSOLE_PALETTE.sectionFrame : CONSOLE_PALETTE.darkActionBorder;
  const innerBg =
    variant === 'highlight' ? CONSOLE_PALETTE.btnFill : CONSOLE_PALETTE.darkActionBg;

  return (
    <div
      className={variant === 'highlight' ? 'console-section-glow' : undefined}
      style={{ position: 'relative', marginTop: '6px' }}
    >
      <div
        className="pixel-step-2"
        style={{
          backgroundColor: borderColor,
          padding: '2px',
        }}
      >
        <div
          className="pixel-step-1"
          style={{
            backgroundColor: innerBg,
            padding: '13px 10px 9px',
            display: 'flex',
            flexDirection: 'column',
            gap: '7px',
          }}
        >
          {children}
        </div>
      </div>

      {/* 上辺中央タイトル */}
      <div
        className="pixel-step-1"
        style={{
          position: 'absolute',
          top: '-8px',
          left: '50%',
          transform: 'translateX(-50%)',
          backgroundColor: borderColor,
          padding: '2px',
        }}
      >
        <div
          className="pixel-step-1 console-text"
          style={{
            backgroundColor: CONSOLE_PALETTE.screenBg,
            padding: '0 8px',
            fontSize: '11px',
            whiteSpace: 'nowrap',
          }}
        >
          {title}
        </div>
      </div>
    </div>
  );
}

const rowBetweenStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '6px',
};
