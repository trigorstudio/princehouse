import type { EnemyKind, FootstepSurface } from './types';

/**
 * Procedural Web Audio retro PS1 synth sound effects engine (zero external audio files).
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;
  private explorationMusic: HTMLAudioElement | null = null;
  private explorationMusicWanted = false;
  private bossMusic: HTMLAudioElement | null = null;
  private bossMode = false;
  private titleMusicActive = false;
  private musicRetryListenersArmed = false;

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.bossMusic) {
      this.bossMusic.muted = m;
      if (m) this.bossMusic.pause();
      else if (this.bossMode || this.titleMusicActive) void this.bossMusic.play().catch(() => {});
    }
    if (!this.explorationMusic) return;
    this.explorationMusic.muted = m;
    if (m) {
      this.explorationMusic.pause();
    } else if (this.explorationMusicWanted && !this.bossMode && !this.titleMusicActive) {
      // ne jamais superposer l'exploration au thème du boss (crackle/clipping)
      void this.explorationMusic.play().catch(() => this.armMusicAutoplayRetry());
    }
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
    const pitch = 0.94 + Math.random() * 0.12;
    this.playNoise(0.09, 2600 * pitch, 'bandpass', 0.18);
    this.playTone(720 * pitch, 480 * pitch, 0.18, 'square', 0.14);
    this.playTone(1180 * pitch, 860 * pitch, 0.22, 'triangle', 0.12);
  }

  public playFireballCast() {
    this.playNoise(0.28, 700, 'bandpass', 0.22);
    this.playTone(480, 140, 0.28, 'sawtooth', 0.14);
  }

  /** Coup d'arc : corde qui claque + sifflement de flèche. */
  public playBowShot() {
    const pitch = 0.95 + Math.random() * 0.1;
    this.playNoise(0.07, 2200 * pitch, 'bandpass', 0.2);
    this.playTone(760 * pitch, 240 * pitch, 0.16, 'triangle', 0.1);
    this.playNoise(0.22, 900, 'highpass', 0.08, 0.05);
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

  public playFootstep(surface: FootstepSurface, intensity = 1) {
    const pitch = 0.9 + Math.random() * 0.22;
    const gain = Math.min(0.11, 0.052 * intensity);
    if (surface === 'grass') {
      this.playNoise(0.075, 520 * pitch, 'lowpass', gain);
      this.playTone(105 * pitch, 58 * pitch, 0.055, 'triangle', gain * 0.34);
    } else if (surface === 'mud') {
      this.playNoise(0.11, 270 * pitch, 'lowpass', gain * 1.15);
      this.playTone(72 * pitch, 34 * pitch, 0.09, 'sine', gain * 0.52);
    } else if (surface === 'obsidian') {
      this.playNoise(0.055, 1350 * pitch, 'bandpass', gain * 0.9);
      this.playTone(150 * pitch, 74 * pitch, 0.055, 'square', gain * 0.38);
    } else {
      this.playNoise(0.06, 860 * pitch, 'bandpass', gain);
      this.playTone(118 * pitch, 62 * pitch, 0.052, 'triangle', gain * 0.42);
    }
  }

  public playLanding(surface: FootstepSurface, fallSpeed = 8) {
    const strength = Math.min(1.5, Math.max(0.6, fallSpeed / 9));
    const pitch = 0.9 + Math.random() * 0.16;
    this.playNoise(0.16, (surface === 'grass' || surface === 'mud' ? 330 : 520) * pitch, 'lowpass', 0.15 * strength);
    this.playTone(92 * pitch, 32 * pitch, 0.14, 'triangle', 0.1 * strength);
  }

  public playEnemyAttack(kind: EnemyKind) {
    const pitch = 0.9 + Math.random() * 0.18;
    if (kind === 'crow' || kind === 'bat') {
      this.playNoise(0.16, 1250 * pitch, 'bandpass', 0.1);
      this.playTone(720 * pitch, 260 * pitch, 0.2, 'sawtooth', 0.08);
    } else if (kind === 'fireslug') {
      this.playNoise(0.18, 900 * pitch, 'lowpass', 0.12);
      this.playTone(180 * pitch, 320 * pitch, 0.18, 'sawtooth', 0.08);
    } else if (kind === 'miniboss') {
      this.playNoise(0.22, 520 * pitch, 'bandpass', 0.18);
      this.playTone(150 * pitch, 55 * pitch, 0.24, 'sawtooth', 0.13);
    } else {
      this.playNoise(0.14, 1050 * pitch, 'bandpass', 0.11);
      this.playTone(280 * pitch, 120 * pitch, 0.13, 'square', 0.06);
    }
  }

  public playEnemyHurt(kind: EnemyKind) {
    const pitch = 0.9 + Math.random() * 0.2;
    if (kind === 'crow' || kind === 'bat') {
      this.playTone(860 * pitch, 390 * pitch, 0.13, 'sawtooth', 0.055);
    } else if (kind === 'fireslug') {
      this.playNoise(0.13, 1500 * pitch, 'highpass', 0.065);
      this.playTone(210 * pitch, 120 * pitch, 0.12, 'sawtooth', 0.05);
    } else if (kind === 'miniboss') {
      this.playTone(155 * pitch, 82 * pitch, 0.2, 'sawtooth', 0.1);
    } else {
      this.playNoise(0.08, 980 * pitch, 'bandpass', 0.07);
      this.playTone(260 * pitch, 150 * pitch, 0.1, 'square', 0.05);
    }
  }

  public playEnemyDeath(kind: EnemyKind) {
    const pitch = 0.9 + Math.random() * 0.18;
    if (kind === 'crow' || kind === 'bat') {
      this.playTone(980 * pitch, 210 * pitch, 0.32, 'sawtooth', 0.11);
      this.playNoise(0.16, 1600 * pitch, 'bandpass', 0.07, 0.03);
    } else if (kind === 'fireslug') {
      this.playNoise(0.38, 2200 * pitch, 'highpass', 0.11);
      this.playTone(190 * pitch, 45 * pitch, 0.34, 'sawtooth', 0.1);
    } else if (kind === 'miniboss') {
      this.playNoise(0.42, 360 * pitch, 'lowpass', 0.25);
      this.playTone(150 * pitch, 34 * pitch, 0.46, 'sawtooth', 0.2);
      this.playNoise(0.16, 900 * pitch, 'bandpass', 0.12, 0.18);
    } else {
      // Skeleton bone clatter: several small brittle impacts after the main crack.
      this.playNoise(0.11, 1100 * pitch, 'bandpass', 0.14);
      this.playTone(220 * pitch, 82 * pitch, 0.13, 'square', 0.09);
      this.playNoise(0.055, 1700 * pitch, 'bandpass', 0.07, 0.09);
      this.playNoise(0.05, 1400 * pitch, 'bandpass', 0.055, 0.16);
      this.playNoise(0.045, 1900 * pitch, 'bandpass', 0.045, 0.23);
    }
  }

  public playLavaSizzle() {
    const pitch = 0.9 + Math.random() * 0.2;
    this.playNoise(0.28, 2500 * pitch, 'highpass', 0.12);
    this.playTone(150 * pitch, 55 * pitch, 0.2, 'sawtooth', 0.08);
  }

  public playSplash() {
    const pitch = 0.92 + Math.random() * 0.16;
    this.playNoise(0.34, 760 * pitch, 'bandpass', 0.2);
    this.playNoise(0.22, 260 * pitch, 'lowpass', 0.17, 0.04);
    this.playTone(210 * pitch, 70 * pitch, 0.24, 'sine', 0.08);
  }

  private ensureExplorationMusic(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.explorationMusic) {
      this.explorationMusic = new Audio('/assets/audio/wind-through-silent-bells.mp3');
      this.explorationMusic.loop = true;
      this.explorationMusic.preload = 'auto';
      this.explorationMusic.volume = 0.28;
    }
    this.explorationMusic.muted = this.muted;
    return this.explorationMusic;
  }

  private armMusicAutoplayRetry() {
    if (this.musicRetryListenersArmed || typeof document === 'undefined') return;
    this.musicRetryListenersArmed = true;
    const retry = () => {
      this.musicRetryListenersArmed = false;
      if (!this.explorationMusicWanted || this.muted || !this.explorationMusic) return;
      void this.explorationMusic.play().catch(() => this.armMusicAutoplayRetry());
    };
    document.addEventListener('pointerdown', retry, { once: true });
    document.addEventListener('keydown', retry, { once: true });
  }

  public startExplorationMusic() {
    this.explorationMusicWanted = true;
    if (this.muted) return;
    if (this.bossMode || this.titleMusicActive) return; // une seule musique à la fois
    const music = this.ensureExplorationMusic();
    if (!music) return;
    void music.play().catch(() => this.armMusicAutoplayRetry());
  }

  public pauseExplorationMusic() {
    this.explorationMusicWanted = false;
    this.explorationMusic?.pause();
  }

  private ensureBossMusic(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.bossMusic) {
      this.bossMusic = new Audio('/assets/audio/boss_music.mp3');
      this.bossMusic.loop = true;
      this.bossMusic.preload = 'auto';
      this.bossMusic.volume = 0.42;
    }
    this.bossMusic.muted = this.muted;
    return this.bossMusic;
  }

  public setBossMode(on: boolean) {
    if (on === this.bossMode) return;
    this.bossMode = on;
    if (on) {
      this.explorationMusic?.pause();
      const music = this.ensureBossMusic();
      if (music && !this.muted) void music.play().catch(() => {});
    } else {
      if (!this.titleMusicActive) this.bossMusic?.pause();
      if (this.explorationMusicWanted) this.startExplorationMusic();
    }
  }

  /** Musique de l'écran titre : réutilise le thème du boss. */
  public startTitleMusic() {
    this.titleMusicActive = true;
    const music = this.ensureBossMusic();
    if (!music || this.muted) return;
    void music.play().catch(() => {
      // Autoplay bloqué avant interaction : réessayer au premier geste utilisateur
      if (typeof document === 'undefined') return;
      const retry = () => {
        if (this.titleMusicActive && !this.muted && this.bossMusic) {
          void this.bossMusic.play().catch(() => {});
        }
      };
      document.addEventListener('pointerdown', retry, { once: true });
      document.addEventListener('keydown', retry, { once: true });
    });
  }

  public stopTitleMusic() {
    this.titleMusicActive = false;
    if (!this.bossMode) this.bossMusic?.pause();
  }

  public isExplorationMusicPlaying(): boolean {
    return !!this.explorationMusic && !this.explorationMusic.paused;
  }

  public dispose() {
    this.explorationMusicWanted = false;
    this.explorationMusic?.pause();
    this.explorationMusic = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
