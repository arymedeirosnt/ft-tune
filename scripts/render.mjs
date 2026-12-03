/**
 * Renderiza SVG em PNG com o navegador do sistema (Edge/Chrome).
 *
 * Sem `playwright install`: usa os canais já instalados na máquina, do mais
 * provável ao mais genérico. Retorna o browser para reaproveitar entre ícones.
 */
import { chromium } from '@playwright/test';

export async function launchBrowser() {
  const channels = [{ channel: 'msedge' }, { channel: 'chrome' }, {}];
  let lastError;

  for (const options of channels) {
    try {
      return await chromium.launch(options);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

/**
 * @param {import('@playwright/test').Browser} browser
 * @param {string} svg            markup completo
 * @param {object} [options]
 * @param {number} [options.width]
 * @param {number} [options.height]
 * @param {string} [options.background] cor de fundo (default transparente)
 * @param {boolean} [options.alpha]
 */
export async function renderSvg(browser, svg, { width = 512, height = width, background = null, alpha = true } = {}) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
    // O fundo transparente do PNG só existe sem `background` no body.
    ...(background ? {} : { colorScheme: 'dark' }),
  });

  const encoded = Buffer.from(svg, 'utf8').toString('base64');
  const bodyStyle = background
    ? `body{margin:0;width:${width}px;height:${height}px;background:${background};display:grid;place-items:center}`
    : `body{margin:0;width:${width}px;height:${height}px;background:transparent;display:grid;place-items:center}`;

  await page.setContent(
    `<!doctype html><html><head><style>${bodyStyle}svg{display:block;width:${width}px;height:${height}px}</style></head>
     <body><img alt="" width="${width}" height="${height}" src="data:image/svg+xml;base64,${encoded}"></body></html>`,
    { waitUntil: 'load' },
  );
  await page.waitForTimeout(60);

  const buffer = await page.screenshot({
    omitBackground: !background && alpha,
    clip: { x: 0, y: 0, width, height },
  });
  await page.close();
  return buffer;
}
