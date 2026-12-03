import { expect, test } from '@playwright/test';

/**
 * Testes do detector de altura (YIN) sem microfone: as amostras são geradas
 * dentro da página, então o teste mede só o algoritmo — nada de dispositivo.
 */
test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

/** Gera um buffer harmônico e devolve o resultado do detector. */
async function measure(page, freq, { partials = 1 } = {}) {
  return page.evaluate(
    async ({ freq: target, partials: count }) => {
      const { detectPitch, decimate } = await import('/js/audio/pitch.js');
      const rate = 48000;
      const size = 4096;
      const buffer = new Float32Array(size);

      for (let i = 0; i < size; i += 1) {
        const phase = (2 * Math.PI * target * i) / rate;
        let sample = Math.sin(phase) * 0.32;
        for (let h = 2; h <= count; h += 1) {
          sample += Math.sin(phase * h) * (0.32 / (h * h));
        }
        buffer[i] = sample;
      }

      const frame = new Float32Array(size / 2);
      decimate(buffer, frame);
      return detectPitch(frame, rate / 2);
    },
    { freq, partials },
  );
}

test.describe('detector de altura', () => {
  const cases = [
    { name: 'lá 440 Hz', freq: 440 },
    { name: 'mi grave 82,41 Hz', freq: 82.41 },
    { name: 'mi agudo 329,63 Hz', freq: 329.63 },
    { name: 'dó 261,63 Hz', freq: 261.63 },
  ];

  for (const item of cases) {
    test(`reconhece ${item.name}`, async ({ page }) => {
      const reading = await measure(page, item.freq);
      expect(reading).not.toBeNull();
      expect(reading.clarity).toBeGreaterThan(0.8);

      const cents = 1200 * Math.log2(reading.freq / item.freq);
      expect(Math.abs(cents)).toBeLessThan(3);
    });
  }

  test('não confunde o harmônico com a fundamental', async ({ page }) => {
    const reading = await measure(page, 110, { partials: 3 });
    expect(reading).not.toBeNull();
    const cents = 1200 * Math.log2(reading.freq / 110);
    expect(Math.abs(cents)).toBeLessThan(6);
  });

  test('silêncio não produz leitura', async ({ page }) => {
    const reading = await page.evaluate(async () => {
      const { detectPitch } = await import('/js/audio/pitch.js');
      return detectPitch(new Float32Array(2048), 24000);
    });
    expect(reading).toBeNull();
  });
});
