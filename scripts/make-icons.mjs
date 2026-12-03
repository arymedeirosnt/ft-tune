/**
 * Gera os ícones do FT-Tune a partir do SVG paramétrico.
 *
 * Saída: `www/icons/{icon-192.png, icon-512.png, icon-maskable-512.png,
 * apple-touch-icon.png, icon.svg}` e `docs/splash.svg`.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { iconSvg, splashSvg } from './icon-art.mjs';
import { launchBrowser, renderSvg } from './render.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ICONS = join(ROOT, 'www', 'icons');

async function main() {
  await mkdir(ICONS, { recursive: true });
  await mkdir(join(ROOT, 'docs'), { recursive: true });

  const browser = await launchBrowser();
  try {
    const jobs = [
      { file: 'icon-192.png', width: 192, svg: iconSvg() },
      { file: 'icon-512.png', width: 512, svg: iconSvg() },
      // Maskable: glifo menor para sobreviver ao recorte circular do Android.
      { file: 'icon-maskable-512.png', width: 512, svg: iconSvg({ glyphScale: 0.78 }) },
      // Apple aplica a própria máscara: placa sangrada, sem arredondamento.
      { file: 'apple-touch-icon.png', width: 180, svg: iconSvg({ square: true }) },
    ];

    for (const job of jobs) {
      const buffer = await renderSvg(browser, job.svg, { width: job.width });
      await writeFile(join(ICONS, job.file), buffer);
      console.log(`✓ www/icons/${job.file} (${job.width}px)`);
    }
  } finally {
    await browser.close();
  }

  await writeFile(join(ICONS, 'icon.svg'), `${iconSvg()}\n`, 'utf8');
  console.log('✓ www/icons/icon.svg');

  await writeFile(join(ROOT, 'docs', 'splash.svg'), `${splashSvg()}\n`, 'utf8');
  console.log('✓ docs/splash.svg');
}

main().catch((error) => {
  console.error('Falha ao gerar ícones:', error);
  process.exitCode = 1;
});
