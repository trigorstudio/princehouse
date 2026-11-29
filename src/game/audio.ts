/**
 * Procedural Web Audio retro PS1 synth sound effects engine (zero external audio files).
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;

  public setMuted(m: boolean) {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.noiseBuffer) {
      const sampleRate = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sampleRate * 1.5, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.16,
    delay = 0,
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(
    duration: number,
    filterFreq: number,
    filterType: BiquadFilterType,
    gainVal = 0.18,
    delay = 0,
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playSwordSwing() {
    const pitch = 0.92 + Math.random() * 0.16;
    this.playNoise(0.16, 1400 * pitch, 'bandpass', 0.18);
    this.playTone(320 * pitch, 110 * pitch, 0.14, 'sawtooth', 0.07);
  }

  public playSwordHit() {
    const pitch = 0.9 + Math.random() * 0.2;
    this.playNoise(0.12, 900 * pitch, 'lowpass', 0.24);
    this.playTone(180 * pitch, 55, 0.15, 'square', 0.15);
  }

  public playMaceSwing() {
    const pitch = 0.9 + Math.random() * 0.14;
    this.playNoise(0.22, 620 * pitch, 'bandpass', 0.22);
    this.playTone(190 * pitch, 65 * pitch, 0.2, 'triangle', 0.12);
  }

  public playMaceHit() {
    const pitch = 0.92 + Math.random() * 0.15;
    this.playNoise(0.18, 420 * pitch, 'lowpass', 0.34);
    this.playTone(125 * pitch, 34, 0.24, 'sawtooth', 0.24);
  }

  public playShieldBlock() {
    this.playTone(720, 480, 0.18, 'square', 0.14);
    this.playTone(1180, 860, 0.22, 'triangle', 0.12);
  }

  public playFireballCast() {
    this.playNoise(0.28, 700, 'bandpass', 0.22);
    this.playTone(480, 140, 0.28, 'sawtooth', 0.14);
  }

  public playExplosion() {
    this.playNoise(0.55, 280, 'lowpass', 0.35);
    this.playTone(110, 32, 0.5, 'sawtooth', 0.22);
  }

  public playJump() {
    this.playTone(170, 310, 0.12, 'triangle', 0.1);
  }

  public playLeverAndBridge() {
    this.playTone(120, 60, 0.35, 'square', 0.18);
    this.playNoise(0.65, 220, 'lowpass', 0.26, 0.25);
    this.playTone(85, 38, 0.55, 'sawtooth', 0.2, 0.35);
  }

  public playEnemyTelegraph(kind: 'crow' | 'slug' | 'boss' | 'skeleton') {
    if (kind === 'crow') {
      this.playTone(780, 440, 0.18, 'sawtooth', 0.09);
    } else if (kind === 'slug') {
      this.playTone(220, 420, 0.22, 'sawtooth', 0.11);
    } else if (kind === 'boss') {
      this.playTone(140, 80, 0.32, 'sawtooth', 0.16);
    } else {
      this.playTone(360, 240, 0.14, 'square', 0.07);
    }
  }

  public playPlayerHurt() {
    this.playTone(160, 65, 0.2, 'sawtooth', 0.22);
    this.playNoise(0.14, 500, 'lowpass', 0.16);
  }

  public playCheckpoint() {
    this.playTone(330, 330, 0.25, 'triangle', 0.12, 0);
    this.playTone(440, 440, 0.25, 'triangle', 0.12, 0.1);
    this.playTone(660, 660, 0.45, 'triangle', 0.14, 0.2);
  }

  public playPageRead() {
    this.playNoise(0.12, 2400, 'highpass', 0.12);
  }

  public playKeyOrChest() {
    this.playTone(523, 523, 0.18, 'square', 0.1, 0);
    this.playTone(659, 659, 0.18, 'square', 0.1, 0.12);
    this.playTone(784, 784, 0.22, 'square', 0.12, 0.24);
    this.playTone(1046, 1046, 0.42, 'triangle', 0.15, 0.36);
  }

  public playDeath() {
    this.playTone(220, 95, 0.45, 'sawtooth', 0.2, 0);
    this.playTone(146, 55, 0.65, 'sawtooth', 0.22, 0.25);
  }

  public playPitFallWhoosh() {
    this.playNoise(1.2, 550, 'bandpass', 0.16);
    this.playTone(300, 90, 1.1, 'sine', 0.08);
  }

  public dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
