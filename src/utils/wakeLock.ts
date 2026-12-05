// Screen Wake Lock API の安全ラッパー

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: 'release', listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

export function isWakeLockSupported(): boolean {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
}

export class WakeLockController {
  private sentinel: WakeLockSentinelLike | null = null;
  private requesting = false;

  async request(): Promise<void> {
    if (!isWakeLockSupported() || this.sentinel || this.requesting) return;
    const nav = navigator as unknown as NavigatorWithWakeLock;
    if (!nav.wakeLock) return;

    this.requesting = true;
    try {
      const lock = await nav.wakeLock.request('screen');
      this.sentinel = lock;
      lock.addEventListener('release', () => {
        if (this.sentinel === lock) {
          this.sentinel = null;
        }
      });
    } catch {
      // バッテリー節約や非アクティブタブ等の環境制約時は安全にフォールバック
      this.sentinel = null;
    } finally {
      this.requesting = false;
    }
  }

  async release(): Promise<void> {
    if (!this.sentinel) return;
    const target = this.sentinel;
    this.sentinel = null;
    try {
      if (!target.released) {
        await target.release();
      }
    } catch {
      // 既に解放済みの場合は無視
    }
  }

  async sync(shouldBeActive: boolean): Promise<void> {
    if (shouldBeActive) {
      await this.request();
    } else {
      await this.release();
    }
  }
}
