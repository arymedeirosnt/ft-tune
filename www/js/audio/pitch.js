/**
 * Detecção de altura (pitch) para o FT-Tune.
 *
 * YIN (de Cheveigné & Kawahara, 2002) numa versão enxuta: função de diferença,
 * normalização cumulativa média e interpolação parabólica no vale escolhido.
 * É o mesmo princípio dos afinadores de palco — preciso em cents e barato o
 * bastante para rodar a 30 quadros por segundo no celular.
 *
 * O buffer chega em `sampleRate` (44,1 ou 48 kHz) e é decimado por 2 antes da
 * análise: o instrumento mais grave da lista (baixo em E1, 41,2 Hz) pede lag
 * de ~580 amostras, que cabe numa janela de 1024 amostras a 24 kHz.
 */

const ANALYSIS_DECIMATION = 2;
const INTEGRATION_WINDOW = 1024;
const MIN_RMS = 0.0032;
const MIN_PEAK = 0.008;
const YIN_THRESHOLD = 0.14;
const FALLBACK_THRESHOLD = 0.3;

export const MIN_FREQ = 38;
export const MAX_FREQ = 1400;

/** Decima o buffer de tempo por média de pares, reduzindo o custo da análise. */
export function decimate(input, output) {
  const n = Math.min(output.length, Math.floor(input.length / ANALYSIS_DECIMATION));
  for (let i = 0; i < n; i++) {
    const a = input[i * ANALYSIS_DECIMATION];
    const b = input[i * ANALYSIS_DECIMATION + 1];
    output[i] = (a + b) * 0.5;
  }
  return n;
}

/**
 * @param {Float32Array} frame buffer já decimado
 * @param {number} rate taxa de amostragem do buffer decimado
 * @returns {{freq:number, clarity:number, rms:number}|null}
 */
export function detectPitch(frame, rate) {
  const n = Math.min(frame.length, INTEGRATION_WINDOW * 2);
  let sum = 0;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const v = frame[i];
    sum += v * v;
    const a = v < 0 ? -v : v;
    if (a > peak) peak = a;
  }
  const rms = Math.sqrt(sum / n);
  if (rms < MIN_RMS || peak < MIN_PEAK) return null;

  const window = Math.min(INTEGRATION_WINDOW, n >> 1);
  const tauMin = Math.max(2, Math.floor(rate / MAX_FREQ));
  const tauMax = Math.min(window - 1, Math.ceil(rate / MIN_FREQ));
  if (tauMax <= tauMin) return null;

  const diff = new Float32Array(tauMax + 1);
  for (let tau = tauMin; tau <= tauMax; tau++) {
    let acc = 0;
    for (let j = 0; j < window; j++) {
      const d = frame[j] - frame[j + tau];
      acc += d * d;
    }
    diff[tau] = acc;
  }

  // cmnd[tau] = diff[tau] * tau / soma(diff[1..tau]) — o "cumulative mean
  // normalized difference" do YIN, que evita escolher múltiplos da fundamental.
  const cmnd = new Float32Array(tauMax + 1);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    running += diff[tau] || 0;
    cmnd[tau] = running > 0 ? (diff[tau] * tau) / running : 1;
  }

  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (cmnd[t] < YIN_THRESHOLD) {
      while (t + 1 <= tauMax && cmnd[t + 1] < cmnd[t]) t++;
      tau = t;
      break;
    }
  }

  if (tau < 0) {
    let best = tauMin;
    let bestValue = 1;
    for (let t = tauMin; t <= tauMax; t++) {
      if (cmnd[t] < bestValue) {
        bestValue = cmnd[t];
        best = t;
      }
    }
    // Sem vale convincente não há nota: melhor não mostrar nada do que mentir.
    if (bestValue > FALLBACK_THRESHOLD) return null;
    tau = best;
  }

  let refined = tau;
  if (tau > tauMin && tau < tauMax) {
    const y0 = cmnd[tau - 1];
    const y1 = cmnd[tau];
    const y2 = cmnd[tau + 1];
    const denom = 2 * (2 * y1 - y2 - y0);
    if (denom !== 0) {
      const shift = (y2 - y0) / denom;
      if (shift > -1 && shift < 1) refined = tau + shift;
    }
  }

  const freq = rate / refined;
  if (!Number.isFinite(freq) || freq < MIN_FREQ || freq > MAX_FREQ) return null;

  const clarity = Math.max(0, Math.min(1, 1 - cmnd[tau]));
  return { freq, clarity, rms };
}

/** Mediana de um array de números (usada para suavizar a leitura). */
export function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
