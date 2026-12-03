import { decimate, detectPitch } from './pitch.js';

/**
 * Entrada do afinador: microfone ou interface de áudio do sistema.
 *
 * O sinal vai para um AnalyserNode e daí para um ganho mudo — sem monitoração,
 * sem realimentação. `autoGainControl`, `noiseSuppression` e `echoCancellation`
 * ficam desligados de propósito: eles alteram o sinal e, portanto, a medida.
 */
export class MicEngine {
  constructor() {
    this.ctx = null;
    this.stream = null;
    this.source = null;
    this.analyser = null;
    this.sink = null;
    this.raw = null;
    this.frame = new Float32Array(2048);
    this.rate = 0;
    this.deviceId = '';
  }

  get running() {
    return this.ctx !== null && this.ctx.state === 'running' && this.stream !== null;
  }

  get sampleRate() {
    return this.ctx ? this.ctx.sampleRate : 0;
  }

  async start(deviceId = '') {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('unsupported');
    }
    this.stop();

    const audio = {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 1,
    };
    if (deviceId) audio.deviceId = { exact: deviceId };

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio, video: false });
    } catch (error) {
      if (deviceId && (error.name === 'OverconstrainedError' || error.name === 'NotFoundError')) {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { ...audio, deviceId: undefined }, video: false });
        this.deviceId = '';
      } else {
        throw error;
      }
    }

    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx({ latencyHint: 'interactive' });
    if (ctx.state === 'suspended') await ctx.resume();

    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = 0;
    const sink = ctx.createGain();
    sink.gain.value = 0;

    source.connect(analyser);
    analyser.connect(sink);
    sink.connect(ctx.destination);

    this.ctx = ctx;
    this.stream = stream;
    this.source = source;
    this.analyser = analyser;
    this.sink = sink;
    this.raw = new Float32Array(analyser.fftSize);
    this.rate = ctx.sampleRate / 2;
    this.deviceId = deviceId;
    return { sampleRate: ctx.sampleRate, deviceId };
  }

  stop() {
    if (this.source) {
      try {
        this.source.disconnect();
      } catch {
        /* já desconectado */
      }
    }
    if (this.analyser) {
      try {
        this.analyser.disconnect();
      } catch {
        /* já desconectado */
      }
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.stream = null;
    this.source = null;
    this.analyser = null;
    this.sink = null;
    this.raw = null;
  }

  /** @returns {{level:number, pitch:{freq:number, clarity:number}|null}} */
  read() {
    if (!this.analyser || !this.raw) return { level: 0, pitch: null };
    this.analyser.getFloatTimeDomainData(this.raw);
    const count = decimate(this.raw, this.frame);
    if (count < 1024) return { level: 0, pitch: null };
    const pitch = detectPitch(this.frame, this.rate);
    const level = pitch ? Math.min(1, Math.sqrt(pitch.rms / 0.16)) : 0;
    return { level, pitch: pitch ? { freq: pitch.freq, clarity: pitch.clarity } : null };
  }
}

export function audioErrorMessage(error) {
  const name = error && error.name ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'MICROFONE BLOQUEADO — LIBERE O ACESSO';
  }
  if (name === 'NotFoundError') return 'NENHUMA ENTRADA DE ÁUDIO ENCONTRADA';
  if (name === 'NotReadableError') return 'ENTRADA EM USO POR OUTRO APP';
  if (error && error.message === 'unsupported') return 'ESTE NAVEGADOR NÃO DÁ ACESSO AO MICROFONE';
  return 'NÃO FOI POSSÍVEL ABRIR A ENTRADA';
}
