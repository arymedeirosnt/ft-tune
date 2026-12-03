import { expect, test } from '@playwright/test';

/** Coleta erros de console/página para falhar cedo se o JS quebrou. */
function watchErrors(page) {
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  return errors;
}

test('o console carrega inteiro e sem erros', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');

  await expect(page.locator('#pedal')).toBeVisible();
  await expect(page.locator('.brand-name')).toContainText('FT·TUNE');
  await expect(page.locator('#pitch-note')).toHaveText(/^[—–]$/);
  await expect(page.locator('#lcd')).toHaveAttribute('data-state', 'idle');

  // Régua do mostrador desenhada pelo JS: 21 marcas de 5 em 5 cents.
  await expect(page.locator('#gauge-ticks line')).toHaveCount(21);
  // Três knobs, quatro pedais.
  await expect(page.locator('.knob')).toHaveCount(3);
  await expect(page.locator('.foot')).toHaveCount(4);
  // Nada de controles órfãos herdados do loop.
  await expect(page.locator('[data-foot="stop"]')).toHaveCount(0);
  await expect(page.locator('[data-foot="tap"]')).toHaveCount(0);

  expect(errors).toEqual([]);
});

test('atalhos e painéis respondem', async ({ page }) => {
  await page.goto('/');

  await page.keyboard.press('m');
  await expect(page.locator('#chip-mode-label')).toHaveText('INSTRUMENTO');
  await expect(page.locator('#strings button')).toHaveCount(6);

  await page.keyboard.press('a');
  await expect(page.locator('#lcd-preset')).toHaveText(/DROP D/);

  await page.keyboard.press('h');
  await expect(page.locator('#btn-hold')).toHaveClass(/is-on/);
  await expect(page.locator('#lcd')).toHaveAttribute('data-state', 'hold');

  await page.keyboard.press('h');
  await page.keyboard.press('m');
  await expect(page.locator('#chip-mode-label')).toHaveText('CROMÁTICO');

  await page.locator('#chip-input').click();
  await expect(page.locator('#input-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#input-dialog')).toBeHidden();

  await page.locator('#help-btn').click();
  await expect(page.locator('#help-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#help-dialog')).toBeHidden();
});

test('calibração e tolerância viajam para o mostrador', async ({ page }) => {
  await page.goto('/');

  await page.locator('#knob-ref').press('ArrowRight');
  await expect(page.locator('#lcd-ref')).toHaveText('440,5 Hz');
  await expect(page.locator('#chip-ref-label')).toHaveText('A=440,5');

  await page.locator('#chip-ref').click();
  await expect(page.locator('#settings-dialog')).toBeVisible();

  await page.locator('#tol-btns button', { hasText: '5' }).click();
  await expect(page.locator('#lcd-tol')).toHaveText('±5 ¢');

  await page.locator('#settings-dialog #ref-btns button', { hasText: '442' }).click();
  await expect(page.locator('#lcd-ref')).toHaveText('442,0 Hz');
  await expect(page.locator('#chip-ref-label')).toHaveText('A=442');
  await page.keyboard.press('Escape');

  // Persistiu: recarregar mantém a calibração.
  await page.reload();
  await expect(page.locator('#lcd-ref')).toHaveText('442,0 Hz');
});

test('tema claro mantém o console escuro', async ({ page }) => {
  await page.goto('/');

  const pedal = page.locator('.pedal');
  const before = await pedal.evaluate((node) => getComputedStyle(node).backgroundColor);

  await page.locator('#theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  const after = await pedal.evaluate((node) => getComputedStyle(node).backgroundColor);
  expect(after).toBe(before);

  await page.locator('#theme-toggle').click();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'light');
});

test('acabamentos trocam o metal, não o acento', async ({ page }) => {
  await page.goto('/');

  const accentOf = () =>
    page.locator('#pedal').evaluate((node) => getComputedStyle(node).getPropertyValue('--orange').trim());
  const classic = await accentOf();

  await page.locator('#chip-finish').click();
  await page.locator('#finish-dialog [data-finish="copper"]').click();
  await expect(page.locator('#pedal')).toHaveAttribute('data-finish', 'copper');
  await expect(page.locator('#finish-status')).toContainText('Cobre');

  // O acabamento troca o metal, mas o acento continua na família laranja.
  const accent = await accentOf();
  const rgb = (hex) => [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
  const [r, g, b] = rgb(accent);
  const [cr, cg, cb] = rgb(classic);

  expect(r).toBeGreaterThan(220);
  expect(g).toBeGreaterThan(90);
  expect(b).toBeLessThan(60);
  expect(classic).not.toBe(accent); // cobre aquece o tom de propósito
  expect(Math.abs(r - cr)).toBeLessThan(40);
  expect(Math.abs(g - cg)).toBeLessThan(40);
  expect(Math.abs(b - cb)).toBeLessThan(40);
});
