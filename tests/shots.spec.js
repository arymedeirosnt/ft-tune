import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const SHOTS = 'docs/shots';

test.beforeAll(async () => {
  await mkdir(SHOTS, { recursive: true });
});

/** Espera o mostrador receber leitura do microfone falso (lá 440). */
async function tune(page) {
  await page.goto('/');
  await page.locator('#btn-listen').click();
  await expect(page.locator('#lcd')).toHaveAttribute('data-state', 'tuned', { timeout: 6000 });
  await page.waitForTimeout(250);
}

test('capturas de tela', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await tune(page);
  await page.screenshot({ path: `${SHOTS}/desktop.png` });
  await page.locator('#pedal').screenshot({ path: `${SHOTS}/pedal.png` });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/mobile.png` });

  await page.setViewportSize({ width: 1000, height: 560 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/landscape.png` });
});

test('capturas dos documentos', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });

  for (const [path, name] of [
    ['/termos/', 'termos'],
    ['/privacidade/', 'privacidade'],
  ]) {
    await page.goto(path);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
  }
});

test('capturas dos painéis', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');

  for (const [chip, dialog, name] of [
    ['#help-btn', '#help-dialog', 'painel-ajuda'],
    ['#chip-ref', '#settings-dialog', 'painel-calibracao'],
    ['#chip-presets', '#presets-dialog', 'painel-afinacoes'],
    ['#chip-tone', '#tone-dialog', 'painel-tom'],
    ['#chip-finish', '#finish-dialog', 'painel-acabamento'],
  ]) {
    await page.locator(chip).click();
    await expect(page.locator(dialog)).toBeVisible();
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
    await page.keyboard.press('Escape');
    await expect(page.locator(dialog)).toBeHidden();
  }
});
