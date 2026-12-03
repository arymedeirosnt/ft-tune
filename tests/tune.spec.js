import { expect, test } from '@playwright/test';

/**
 * Fluxo real de afinação: o navegador recebe `fixtures/a4-440.wav` como
 * microfone falso (playwright.config.js), então estes testes exercitam
 * mediaDevices → AudioContext → YIN → mostrador.
 */

/** Abre o app, liga a escuta e espera a primeira leitura. */
async function listen(page) {
  await page.goto('/');
  await page.locator('#btn-listen').click();
  await expect(page.locator('#lcd')).not.toHaveAttribute('data-state', 'idle', { timeout: 4000 });
  await expect(page.locator('#pitch-note')).toHaveText('A', { timeout: 4000 });
}

test('detecta lá 440 e marca como afinado', async ({ page }) => {
  await listen(page);

  await expect(page.locator('#lcd')).toHaveAttribute('data-state', 'tuned', { timeout: 4000 });
  await expect(page.locator('#pitch-oct')).toHaveText('4');
  await expect(page.locator('#pitch-cents')).toContainText('0');
  await expect(page.locator('#pitch-hz')).toContainText('440');
  await expect(page.locator('#mic-led')).toHaveAttribute('data-on', 'true');
  await expect(page.locator('#lcd-msg')).toHaveText('AFINADO');
  await expect(page.locator('#lcd-confidence')).toContainText('%');
});

test('o histórico registra a nota afinada', async ({ page }) => {
  await listen(page);
  await expect(page.locator('#lcd')).toHaveAttribute('data-state', 'tuned', { timeout: 4000 });

  await page.waitForTimeout(700);
  await page.locator('#chip-history').click();
  await expect(page.locator('#history-dialog')).toBeVisible();
  await expect(page.locator('#hist-list li').first()).toContainText('A');
  await expect(page.locator('#hist-list li').first()).toContainText('440');
});

test('congelar mantém a última leitura na tela', async ({ page }) => {
  await listen(page);
  await expect(page.locator('#lcd')).toHaveAttribute('data-state', 'tuned', { timeout: 4000 });

  await page.keyboard.press('h');
  await expect(page.locator('#lcd')).toHaveAttribute('data-state', 'hold');
  await expect(page.locator('#btn-hold')).toHaveClass(/is-on/);
  await expect(page.locator('#lcd-msg')).toHaveText(/CONGELAD/);

  const frozen = await page.locator('#pitch-note').textContent();
  await page.waitForTimeout(500);
  await expect(page.locator('#pitch-note')).toHaveText(frozen);

  await page.keyboard.press('h');
  await expect(page.locator('#lcd')).not.toHaveAttribute('data-state', 'hold');
});

test('calibrar mais alto deixa a mesma nota abaixo do alvo', async ({ page }) => {
  await listen(page);
  await expect(page.locator('#lcd')).toHaveAttribute('data-state', 'tuned', { timeout: 4000 });

  // Lá 440 com referência em 442 fica ~7,85 cents abaixo.
  await page.locator('#chip-ref').click();
  await page.locator('#settings-dialog #ref-btns button', { hasText: '442' }).click();
  await page.keyboard.press('Escape');

  await expect(page.locator('#lcd')).toHaveAttribute('data-state', 'flat', { timeout: 4000 });
  await expect(page.locator('#lcd-msg')).toHaveText('ESTIQUE A CORDA');
  const cents = await page.locator('#pitch-cents').textContent();
  expect(Math.abs(Number(cents.replace(/[^\d,-]/g, '').replace(',', '.')))).toBeGreaterThan(4);
});

test('tolerância estreita desfaz o selo de afinado', async ({ page }) => {
  await listen(page);

  // Referência 441 deixa 440 a ~3,9 cents: dentro de ±5, fora de ±1.
  await page.locator('#chip-ref').click();
  await page.locator('#settings-dialog #ref-btns button', { hasText: '441' }).click();
  await page.locator('#tol-btns button', { hasText: /^±5$/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#lcd-tol')).toHaveText('±5 ¢');
  await expect(page.locator('#lcd')).toHaveAttribute('data-state', 'tuned', { timeout: 4000 });

  await page.locator('#chip-ref').click();
  await page.locator('#tol-btns button', { hasText: /^±1$/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#lcd-tol')).toHaveText('±1 ¢');
  await expect(page.locator('#lcd')).toHaveAttribute('data-state', 'flat', { timeout: 4000 });
});

test('modo instrumento trava na corda mais próxima', async ({ page }) => {
  await listen(page);
  await page.keyboard.press('m');
  await expect(page.locator('#chip-mode-label')).toHaveText('INSTRUMENTO');

  // Lá 440 pertence à 5ª corda da guitarra (A2 → A4 seria fora); usa a
  // corda de Lá 2 (110 Hz), então o alvo exibido é a nota mais próxima.
  await expect(page.locator('#strings button')).toHaveCount(6);
  await expect(page.locator('#strings button.is-on')).toHaveCount(1);
  await expect(page.locator('#pitch-target')).toContainText('Hz');
});

test('tom de referência toca e para', async ({ page }) => {
  await page.goto('/');
  await page.locator('#chip-tone').click();
  await expect(page.locator('#tone-dialog')).toBeVisible();

  // O chip marca o painel aberto; quem toca é o botão de nota.
  await expect(page.locator('#chip-tone')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#tone-notes button', { hasText: 'A' }).first().click();
  await expect(page.locator('#tone-status')).toContainText(/Tocando 440/i);

  await page.locator('#tone-stop').click();
  await expect(page.locator('#tone-status')).toContainText(/Nenhum tom/i);

  await page.keyboard.press('Escape');
  await expect(page.locator('#tone-dialog')).toBeHidden();
  await expect(page.locator('#chip-tone')).toHaveAttribute('aria-pressed', 'false');
});
