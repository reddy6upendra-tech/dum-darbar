/**
 * Procedural Web Audio API Foley & Deccan Ambience Engine
 * Zero broken external MP3 dependencies; works offline at ultra-low latency.
 */

class DumAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private musicActive = false;
  private tablaTimer: number | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private beatStep = 0;

  constructor() {
    try {
      this.muted = localStorage.getItem('dum_darbar_muted') === '1';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    try {
      localStorage.setItem('dum_darbar_muted', mute ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) this.playTap();
    return this.muted;
  }

  private createNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    const len = this.ctx.sampleRate * 1.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  public playTap(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.06);
    gain.gain.setValueAtTime(0.16, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  public playSealThump(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.16);
    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.21);
  }

  public playFanEmber(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(550, t);
    filter.frequency.exponentialRampToValueAtTime(1400, t + 0.18);
    filter.Q.value = 1.6;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.28, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.3);
  }

  public playDumReveal(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    // Dramatic steam whoosh + warm brass chord
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1100, t);
    filter.frequency.exponentialRampToValueAtTime(3400, t + 0.45);
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.001, t);
    sGain.gain.linearRampToValueAtTime(0.22, t + 0.08);
    sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
    src.connect(filter).connect(sGain).connect(this.masterGain);
    src.start(t);
    src.stop(t + 0.6);

    [293.66, 369.99, 440, 587.33].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.001, t + idx * 0.045);
      g.gain.linearRampToValueAtTime(0.11, t + idx * 0.045 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
      osc.connect(g).connect(this.masterGain);
      osc.start(t + idx * 0.045);
      osc.stop(t + 0.7);
    });
  }

  public playCoinCombo(comboMult = 1): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const shift = comboMult >= 2 ? 1.25 : comboMult >= 1.5 ? 1.12 : 1;
    const notes = [880 * shift, 1174.66 * shift, 1567.98 * shift];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.001, t + idx * 0.055);
      g.gain.linearRampToValueAtTime(0.16, t + idx * 0.055 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.055 + 0.28);
      osc.connect(g).connect(this.masterGain);
      osc.start(t + idx * 0.055);
      osc.stop(t + idx * 0.055 + 0.3);
    });
  }

  public playUpgradeFanfare(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.001, t + idx * 0.08);
      g.gain.linearRampToValueAtTime(0.18, t + idx * 0.08 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.08 + 0.5);
      osc.connect(g).connect(this.masterGain);
      osc.start(t + idx * 0.08);
      osc.stop(t + idx * 0.08 + 0.55);
    });
  }

  public playError(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.linearRampToValueAtTime(135, t + 0.14);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  public startAmbientGroove(isRush = false): void {
    if (this.musicActive) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    this.musicActive = true;
    // Gentle 8-beat Teentaal-inspired soft tabla pulse
    const pattern = [1, 0, 0.5, 0, 0.7, 0, 0.4, 0.6];
    const schedule = () => {
      if (!this.musicActive || !this.ctx || !this.masterGain) return;
      if (!this.muted && this.ctx.state === 'running') {
        const amp = pattern[this.beatStep % pattern.length];
        if (amp > 0) {
          const t = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          const isLow = this.beatStep % 4 === 0;
          osc.frequency.setValueAtTime(isLow ? 112 : 245, t);
          osc.frequency.exponentialRampToValueAtTime(isLow ? 78 : 190, t + 0.09);
          g.gain.setValueAtTime(0.045 * amp, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
          osc.connect(g).connect(this.masterGain);
          osc.start(t);
          osc.stop(t + 0.16);
        }
        this.beatStep++;
      }
      const interval = isRush ? 260 : 380;
      this.tablaTimer = window.setTimeout(schedule, interval);
    };
    schedule();
  }

  public stopAmbientGroove(): void {
    this.musicActive = false;
    if (this.tablaTimer !== null) {
      window.clearTimeout(this.tablaTimer);
      this.tablaTimer = null;
    }
  }
}

export const audioEngine = new DumAudioEngine();
