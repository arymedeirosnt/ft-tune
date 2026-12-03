/**
 * Tom de referência: uma senoide pura na frequência pedida, com rampas curtas
 * de entrada e saída para não estalar. Serve para afinar de ouvido e para
 * conferir a calibração com outro instrumento.
 */
export class TonePlayer {
  constructor() {
    this.ctx = null;
    this.osc = null;
    this.gain = null;
    this.freq = 0;
    this.volume = 0.35;
  }

  get playing() {
    return this.osc !== null;
  }

  async ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      return this.ctx;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new Ctx({ latencyHint: 'interactive' });
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    return this.ctx;
  }

  async play(freq) {
    const ctx = await this.ensure();
    this.stop();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, this.volume), now + 0.04);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    this.osc = osc;
    this.gain = gain;
    this.freq = freq;
  }

  stop() {
    if (!this.osc || !this.ctx) {
      this.osc = null;
      this.gain = null;
      this.freq = 0;
      return;
    }
    const ctx = this.ctx;
    const osc = this.osc;
    const gain = this.gain;
    const now = ctx.currentTime;
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      osc.stop(now + 0.08);
    } catch {
      /* oscilador já parado */
    }
    this.osc = null;
    this.gain = null;
    this.freq = 0;
  }

  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.gain && this.ctx) {
      const now = this.ctx.currentTime;
      this.gain.gain.cancelScheduledValues(now);
      this.gain.gain.linearRampToValueAtTime(Math.max(0.0001, this.volume), now + 0.05);
    }
  }
}
