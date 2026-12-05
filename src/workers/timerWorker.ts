// Date.now() 差分基準で1秒ごとにティックを監視する Web Worker

export type WorkerInboundMessage =
  | { type: 'START'; targetEndTime: number }
  | { type: 'STOP' }
  | { type: 'SYNC'; targetEndTime: number };

export type WorkerOutboundMessage =
  | { type: 'TICK'; now: number; remainingMs: number }
  | { type: 'COMPLETE'; now: number };

let timerId: number | null = null;
let currentTargetEndTime = 0;

function clearTimer(): void {
  if (timerId !== null) {
    self.clearInterval(timerId);
    timerId = null;
  }
}

function emitTick(): void {
  const now = Date.now();
  const remainingMs = Math.max(0, currentTargetEndTime - now);
  if (remainingMs <= 0) {
    clearTimer();
    const completeMsg: WorkerOutboundMessage = { type: 'COMPLETE', now };
    self.postMessage(completeMsg);
    return;
  }
  const tickMsg: WorkerOutboundMessage = { type: 'TICK', now, remainingMs };
  self.postMessage(tickMsg);
}

self.onmessage = (event: MessageEvent<WorkerInboundMessage>) => {
  const msg = event.data;
  if (msg.type === 'START') {
    currentTargetEndTime = msg.targetEndTime;
    clearTimer();
    emitTick();
    if (currentTargetEndTime > Date.now()) {
      timerId = self.setInterval(emitTick, 1000);
    }
  } else if (msg.type === 'STOP') {
    clearTimer();
  } else if (msg.type === 'SYNC') {
    currentTargetEndTime = msg.targetEndTime;
    emitTick();
  }
};
