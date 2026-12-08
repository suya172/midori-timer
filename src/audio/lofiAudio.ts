// Web Audio API によるプロシージャル Lo-fi 音響エンジン（外部音声ファイル不使用）

export class LofiAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private idleNoiseGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private ambientStarted = false;

  private volume = 0.65;
  private ambientEnabled = true;
  private isRunning = false;

  /**
   * 初回ユーザー操作時に AudioContext を初期化・再開する
   */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.volume;
      master.connect(ctx.destination);
      this.masterGain = master;

      // リバーブ（ステレオ指数減衰ノイズIR）
      const convolver = ctx.createConvolver();
      convolver.buffer = this.createReverbImpulse(ctx, 2.1, 2.4);
      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.28;
      convolver.connect(reverbSend);
      reverbSend.connect(master);
      this.reverbNode = convolver;
      this.reverbSend = reverbSend;

      this.setupAmbientLayer(ctx, master);
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.updateAmbientState();
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.linearRampToValueAtTime(this.volume, now + 0.08);
    }
  }

  setAmbientEnabled(enabled: boolean): void {
    this.ambientEnabled = enabled;
    this.updateAmbientState();
  }

  setRunning(running: boolean): void {
    this.isRunning = running;
    this.updateAmbientState();
  }

  private updateAmbientState(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (this.ambientGain) {
      const ambientTarget = this.ambientEnabled && this.isRunning ? 1.0 : 0.0;
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setValueAtTime(this.ambientGain.gain.value, now);
      this.ambientGain.gain.linearRampToValueAtTime(ambientTarget, now + 0.8);
    }

    if (this.idleNoiseGain) {
      const idleNoiseTarget = this.ambientEnabled && !this.isRunning ? 0.018 : 0.0;
      this.idleNoiseGain.gain.cancelScheduledValues(now);
      this.idleNoiseGain.gain.setValueAtTime(this.idleNoiseGain.gain.value, now);
      this.idleNoiseGain.gain.linearRampToValueAtTime(idleNoiseTarget, now + 0.8);
    }
  }

  /**
   * ピンクノイズ＋ローパスによる静かな宇宙ドローン＆微弱なレコードクラックルを構築
   */
  private setupAmbientLayer(ctx: AudioContext, destination: AudioNode): void {
    if (this.ambientStarted) return;
    this.ambientStarted = true;

    const ambientGain = ctx.createGain();
    ambientGain.gain.value = 0;
    ambientGain.connect(destination);
    this.ambientGain = ambientGain;

    // 1. ピンクノイズ＋ローパスフィルタ（260Hz付近をLFOでゆっくり揺らす）
    const pinkBuffer = this.createPinkNoiseBuffer(ctx, 4.0);
    const pinkSource = ctx.createBufferSource();
    pinkSource.buffer = pinkBuffer;
    pinkSource.loop = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 260;
    lowpass.Q.value = 0.7;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 85;
    lfo.connect(lfoGain);
    lfoGain.connect(lowpass.frequency);

    const pinkGain = ctx.createGain();
    pinkGain.gain.value = 0.14;

    pinkSource.connect(lowpass);
    lowpass.connect(pinkGain);
    pinkGain.connect(ambientGain);
    pinkSource.start();
    lfo.start();

    // 2. 静かな低音宇宙ドローン（C2 + G2）
    const droneFreqs = [65.41, 98.0];
    for (const freq of droneFreqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const oscGain = ctx.createGain();
      oscGain.gain.value = 0.028;
      osc.connect(oscGain);
      oscGain.connect(ambientGain);
      osc.start();
    }

    // 3. 微弱なレコードクラックル音
    const crackleBuffer = this.createCrackleBuffer(ctx, 5.0);
    const crackleSource = ctx.createBufferSource();
    crackleSource.buffer = crackleBuffer;
    crackleSource.loop = true;

    const crackleFilter = ctx.createBiquadFilter();
    crackleFilter.type = 'bandpass';
    crackleFilter.frequency.value = 2100;
    crackleFilter.Q.value = 1.4;

    const crackleGain = ctx.createGain();
    crackleGain.gain.value = 0.045;

    crackleSource.connect(crackleFilter);
    crackleFilter.connect(crackleGain);
    crackleGain.connect(ambientGain);
    crackleSource.start();

    // 4. タイマー非動作中用の静かなホワイトノイズ（高域を丸めた微弱な空間ノイズ）
    const whiteBuffer = this.createWhiteNoiseBuffer(ctx, 4.0);
    const whiteSource = ctx.createBufferSource();
    whiteSource.buffer = whiteBuffer;
    whiteSource.loop = true;

    const whiteFilter = ctx.createBiquadFilter();
    whiteFilter.type = 'lowpass';
    whiteFilter.frequency.value = 1400;
    whiteFilter.Q.value = 0.5;

    const idleNoiseGain = ctx.createGain();
    idleNoiseGain.gain.value = 0;

    whiteSource.connect(whiteFilter);
    whiteFilter.connect(idleNoiseGain);
    idleNoiseGain.connect(destination);
    whiteSource.start();
    this.idleNoiseGain = idleNoiseGain;
  }

  /**
   * レーザー発射SE（800Hz〜1.2kHz付近で高域をカットした丸みのあるローファイ音）
   */
  playLaser(): void {
    if (!this.ctx || !this.masterGain || this.volume <= 0.01) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.13);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 980;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    if (this.reverbNode) gain.connect(this.reverbNode);

    osc.start(now);
    osc.stop(now + 0.15);
  }

  /**
   * 彗星撃墜・着弾SE（丸みのあるローファイ衝撃音）
   */
  playImpact(): void {
    if (!this.ctx || !this.masterGain || this.volume <= 0.01) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.2);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 840;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.23);
  }

  /**
   * 落下ドット回収SE（800Hz〜1.2kHz ローパス済みの優しいペンタトニック音、連続ドラッグ時は音程上昇）
   */
  playCollect(comboIndex: number): void {
    if (!this.ctx || !this.masterGain || this.volume <= 0.01) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    const clampedIdx = Math.max(0, Math.min(pentatonic.length - 1, comboIndex));
    const freq = pentatonic[clampedIdx];

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1120;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    if (this.reverbNode) gain.connect(this.reverbNode);

    osc.start(now);
    osc.stop(now + 0.36);
  }

  /**
   * グリーナー長押し注入時の柔らかいローファイ・パルス音
   */
  playInjectPulse(): void {
    if (!this.ctx || !this.masterGain || this.volume <= 0.01) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(330, now);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.16);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 780;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.07, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    if (this.reverbNode) gain.connect(this.reverbNode);

    osc.start(now);
    osc.stop(now + 0.24);
  }

  /**
   * リユース砲タップ時の開始/一時停止トグル音
   */
  playCannonToggle(started: boolean): void {
    if (!this.ctx || !this.masterGain || this.volume <= 0.01) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const notes = started ? [392.0, 523.25] : [440.0, 329.63];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.06;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 920;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      if (this.reverbNode) gain.connect(this.reverbNode);

      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  /**
   * セッション完了通知: リバーブ付きエレクトリックピアノ調の穏やかな和音
   */
  playPhaseComplete(kind: 'focus' | 'break' | 'complete100'): void {
    if (!this.ctx || !this.masterGain || this.volume <= 0.01) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Cmaj9 / Fmaj9 / 100%祝祭アルペジオ
    const chord =
      kind === 'focus'
        ? [261.63, 329.63, 392.0, 493.88, 587.33]
        : kind === 'break'
          ? [349.23, 440.0, 523.25, 659.25, 783.99]
          : [261.63, 329.63, 392.0, 493.88, 587.33, 659.25, 783.99];

    const stepDelay = kind === 'complete100' ? 0.09 : 0.055;

    chord.forEach((freq, i) => {
      const start = now + i * stepDelay;
      // エレピ風: 基音サイン + 減衰の早い2倍音サイン
      const fundamental = ctx.createOscillator();
      fundamental.type = 'sine';
      fundamental.frequency.setValueAtTime(freq, start);

      const overtone = ctx.createOscillator();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2, start);

      const overtoneGain = ctx.createGain();
      overtoneGain.gain.setValueAtTime(0.03, start);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0005, start + 0.35);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1180;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, start);
      env.gain.linearRampToValueAtTime(0.08, start + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0008, start + 2.1);

      fundamental.connect(filter);
      overtone.connect(overtoneGain);
      overtoneGain.connect(filter);
      filter.connect(env);

      env.connect(this.masterGain!);
      if (this.reverbNode) env.connect(this.reverbNode);
      if (this.reverbSend) {
        this.reverbSend.gain.value = 0.35;
      }

      fundamental.start(start);
      overtone.start(start);
      fundamental.stop(start + 2.15);
      overtone.stop(start + 0.4);
    });
  }

  private createWhiteNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private createCrackleBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < length; i++) {
      if (Math.random() < 0.0014) {
        data[i] = (Math.random() * 2 - 1) * 0.65;
      } else {
        data[i] = 0;
      }
    }
    return buffer;
  }

  private createReverbImpulse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const channelData = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = 1 - i / length;
        channelData[i] = (Math.random() * 2 - 1) * Math.pow(t, decay);
      }
    }
    return impulse;
  }
}
