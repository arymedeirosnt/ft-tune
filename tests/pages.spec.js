import { expect, test } from '@playwright/test';

const BASE = 'http://127.0.0.1:4175';

test.describe('termos e privacidade', () => {
  test('páginas de conteúdo carregam no padrão do FT-Loop', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto(`${BASE}/termos/`);
    await expect(page.locator('h1')).toHaveText('Termos de uso');
    await expect(page.locator('.doc-kicker')).toContainText('versão 1');
    await expect(page.locator('.doc-toc a')).toHaveCount(12);
    await expect(page.locator('.prose h2')).toHaveCount(12);
    await expect(page.locator('.doc-foot-links a')).toHaveCount(4);

    await page.goto(`${BASE}/privacidade/`);
    await expect(page.locator('h1')).toHaveText('Política de privacidade');
    await expect(page.locator('.doc-toc a')).toHaveCount(10);
    await expect(page.locator('.callout b')).toHaveText('O áudio não sai do seu aparelho');
    await expect(page.locator('table code', { hasText: 'fttune.settings.v1' })).toHaveCount(1);
    await expect(page.locator('body')).toContainText('não guarda áudio em disco');

    expect(errors).toEqual([]);
  });

  test('o tema segue a escolha salva e alterna nas páginas', async ({ page }) => {
    await page.goto(`${BASE}/termos/`);
    await page.evaluate(() => localStorage.setItem('fttune.theme', 'light'));
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.locator('#theme-toggle').click();
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'light');
    await expect(page.evaluate(() => localStorage.getItem('fttune.theme'))).resolves.toBe('dark');
  });

  test('o app aponta para os documentos e vice-versa', async ({ page, request }) => {
    await page.goto(BASE);
    await expect(page.locator('.below-fold-links a[href="privacidade/"]')).toHaveCount(1);
    await expect(page.locator('.below-fold-links a[href="termos/"]')).toHaveCount(1);

    for (const path of ['/termos/', '/privacidade/']) {
      const response = await request.get(BASE + path);
      expect(response.status()).toBe(200);
    }
  });
});
