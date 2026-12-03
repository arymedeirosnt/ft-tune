#!/usr/bin/env node
/**
 * Publica dist/web/ft-tune/ no servidor da Flytech por SSH (rsync ou scp).
 *
 * O CI usa os secrets do GitHub; localmente as mesmas variáveis podem vir do
 * ambiente ou de um `.env.deploy` na raiz (que fica fora do Git):
 *
 *   HOSTINGER_SSH_HOST=123.45.67.89
 *   HOSTINGER_SSH_USER=u123456789
 *   HOSTINGER_SSH_PORT=65002
 *   HOSTINGER_SSH_PATH=public_html/ft-tune
 *   HOSTINGER_SSH_KEY=C:\caminho\id_ed25519      (opcional)
 *
 *   node scripts/deploy-scp.mjs --dry-run   → mostra os comandos
 *   node scripts/deploy-scp.mjs             → publica
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'dist', 'web', 'ft-tune');
const ENV_FILE = path.join(ROOT, '.env.deploy');
const dryRun = process.argv.includes('--dry-run');

function loadEnvFile() {
  if (!existsSync(ENV_FILE)) return;
  for (const raw of readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnvFile();

const host = process.env.HOSTINGER_SSH_HOST;
const user = process.env.HOSTINGER_SSH_USER;
const port = process.env.HOSTINGER_SSH_PORT || '65002';
const remote = process.env.HOSTINGER_SSH_PATH || 'public_html/ft-tune';
const key = process.env.HOSTINGER_SSH_KEY;

if (!existsSync(path.join(SOURCE, 'index.html'))) {
  console.error('✗ dist/web/ft-tune/index.html não existe — rode `pnpm build:web` antes.');
  process.exit(1);
}

if (!host || !user) {
  console.error('✗ Faltam HOSTINGER_SSH_HOST e HOSTINGER_SSH_USER.');
  console.error('  Crie um .env.deploy na raiz (fora do Git) ou exporte as variáveis.');
  process.exit(1);
}

const target = `${user}@${host}`;
const ssh = ['-p', port, '-o', 'StrictHostKeyChecking=accept-new', '-o', 'ConnectTimeout=20'];
if (key) ssh.push('-i', key);

const commands = [
  { label: 'garante a pasta remota', cmd: 'ssh', args: [...ssh, target, `mkdir -p '${remote}'`] },
  {
    label: 'envia os arquivos',
    cmd: 'rsync',
    args: ['-az', '--delete', '-e', `ssh ${ssh.join(' ')}`, `${SOURCE}/`, `${target}:${remote}/`],
    fallback: {
      cmd: 'scp',
      args: [...ssh.map((a) => (a === '-p' ? '-P' : a)), '-r', `${SOURCE}/.`, `${target}:${remote}/`],
    },
  },
];

function run(cmd, args) {
  if (dryRun) {
    console.log(`  $ ${cmd} ${args.join(' ')}`);
    return 0;
  }
  return spawnSync(cmd, args, { stdio: 'inherit' }).status ?? 1;
}

console.log(`→ ${SOURCE}`);
console.log(`→ ${target}:${remote}${dryRun ? '  (dry-run)' : ''}`);

for (const step of commands) {
  console.log(`\n• ${step.label}`);
  let status = run(step.cmd, step.args);
  if (status !== 0 && step.fallback) {
    console.warn(`  ${step.cmd} falhou (código ${status}) — tentando ${step.fallback.cmd}.`);
    status = run(step.fallback.cmd, step.fallback.args);
  }
  if (status !== 0) {
    console.error(`✗ Falhou em "${step.label}" (código ${status}).`);
    process.exit(status === 0 ? 1 : status);
  }
}

console.log(
  dryRun ? '\n✓ dry-run: nada foi enviado.' : '\n✓ Publicado em https://flytech.dev/ft-tune/'
);
