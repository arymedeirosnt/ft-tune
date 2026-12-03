/**
 * Gera os WAVs de teste usados pelo Chromium como microfone falso.
 *
 * `--use-file-for-fake-audio-capture` só aceita um arquivo por instância, então
 * cada frequência vira um fixture próprio. 16-bit PCM mono 48 kHz é o formato
 * que o Chromium consome sem reamostrar.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'fixtures');
const RATE = 48000;

/** WAV com um tom estável + harmônicos leves, mais realista que uma senoide pura. */
function toneWav(frequency, seconds = 2) {
  const frames = Math.round(RATE * seconds);
  const data = Buffer.alloc(frames * 2);
  // 0.25 de amplitude deixa margem para o pico dos harmônicos.
  const partials = [
    [1, 0.25],
    [2, 0.06],
    [3, 0.025],
  ];

  for (let i = 0; i < frames; i += 1) {
    const t = i / RATE;
    let sample = 0;
    for (const [harmonic, gain] of partials) sample += Math.sin(2 * Math.PI * frequency * harmonic * t) * gain;
    // Fade curto nas pontas para o loop do Chromium não estalar.
    const edge = Math.min(1, t / 0.02, (seconds - t) / 0.02);
    const value = Math.max(-1, Math.min(1, sample * edge));
    data.writeInt16LE(Math.round(value * 32767), i * 2);
  }

  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // tamanho do bloco fmt
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(data.length, 40);

  return Buffer.concat([header, data]);
}

// Um fixture basta: o teste de DSP cobre graves/agudos com buffers sintéticos.
const FIXTURES = [['a4-440.wav', 440]];

await mkdir(OUT, { recursive: true });
for (const [name, frequency] of FIXTURES) {
  await writeFile(join(OUT, name), toneWav(frequency));
  console.log(`✓ fixtures/${name} — ${frequency} Hz`);
}
