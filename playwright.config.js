import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';

const PORT = 4175;

// Local usa o Edge já instalado; no CI (ubuntu) o Chromium do Playwright é o
// único disponível. PW_CHANNEL força um canal específico quando necessário.
const CHANNEL = process.env.PW_CHANNEL || (process.env.CI ? undefined : 'msedge');

// O Chromium aceita um único arquivo de áudio falso por instância: todos os
// testes de fluxo compartilham o tom de referência de 440 Hz.
const AUDIO = resolve('fixtures/a4-440.wav');

export default defineConfig({
  testDir: './tests',
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1280, height: 900 },
    channel: CHANNEL,
    permissions: ['microphone'],
    serviceWorkers: 'block',
    launchOptions: {
      args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        `--use-file-for-fake-audio-capture=${AUDIO}`,
        '--autoplay-policy=no-user-gesture-required',
        '--mute-audio',
      ],
    },
  },
  webServer: {
    command: 'node scripts/serve.mjs',
    port: PORT,
    reuseExistingServer: true,
    timeout: 20_000,
  },
});
