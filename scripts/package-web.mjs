#!/usr/bin/env node
/**
 * Empacota ./www numa pasta pronta para publicar em https://flytech.dev/ft-tune/
 *
 * O app vive numa subpasta do domínio da agência, então o pacote mantém o
 * prefixo `ft-tune/`: extraia o zip dentro de `public_html/` e os arquivos
 * caem exatamente onde a URL canônica espera.
 *
 * Sem dependências e sem build — só copia e (opcionalmente) compacta.
 *
 *   node scripts/package-web.mjs           → dist/web/ft-tune/ + dist/ft-tune-web.zip
 *   node scripts/package-web.mjs --no-zip  → só a pasta
 */
import { cp, mkdir, rm, readdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'www');
const OUT = path.join(ROOT, 'dist', 'web');
const BUNDLE = path.join(OUT, 'ft-tune');
// Fora de OUT de propósito: CreateFromDirectory não aceita o destino dentro da
// própria pasta que está sendo compactada.
const ZIP = path.join(ROOT, 'dist', 'ft-tune-web.zip');

const wantZip = !process.argv.includes('--no-zip');

async function countFiles(dir) {
  let total = 0;
  let bytes = 0;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = await countFiles(full);
      total += nested.total;
      bytes += nested.bytes;
    } else {
      total += 1;
      bytes += (await stat(full)).size;
    }
  }
  return { total, bytes };
}

function zipFolder(source, destination) {
  if (process.platform === 'win32') {
    // ZipFile.CreateFromDirectory mantém dotfiles, que Compress-Archive -Path <dir>\* descarta.
    const script = [
      'Add-Type -AssemblyName System.IO.Compression.FileSystem',
      `[System.IO.Compression.ZipFile]::CreateFromDirectory(${JSON.stringify(source)}, ${JSON.stringify(destination)}, 1, $false)`,
    ].join('; ');
    const run = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      stdio: 'inherit',
    });
    return run.status === 0;
  }

  const run = spawnSync('zip', ['-qr', destination, '.'], { cwd: source, stdio: 'inherit' });
  return run.status === 0;
}

const started = Date.now();

if (!existsSync(path.join(SOURCE, 'index.html'))) {
  console.error('✗ www/index.html não existe — nada para empacotar.');
  process.exit(1);
}

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
await cp(SOURCE, BUNDLE, { recursive: true });

const { total, bytes } = await countFiles(BUNDLE);
console.log(`✓ ${path.relative(ROOT, BUNDLE)} (${total} arquivos, ${(bytes / 1024).toFixed(1)} kB)`);

if (wantZip) {
  // ZipFile.CreateFromDirectory não sobrescreve: apaga o pacote anterior.
  await rm(ZIP, { force: true });
  const ok = zipFolder(OUT, ZIP);
  if (ok && existsSync(ZIP)) {
    const size = (await stat(ZIP)).size;
    console.log(`✓ ${path.relative(ROOT, ZIP)} (${(size / 1024).toFixed(1)} kB)`);
  } else {
    console.warn('! não consegui gerar o zip — a pasta acima serve para FTP/File Manager.');
  }
}

console.log(`\nPróximo passo: suba o conteúdo de ${path.relative(ROOT, BUNDLE)} para`);
console.log('public_html/ft-tune/ no Hostinger e abra https://flytech.dev/ft-tune/');
console.log(`(${Date.now() - started} ms)`);
