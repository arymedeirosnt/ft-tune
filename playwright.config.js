import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';

const PORT = 4175;

// O Chromium só aceita um arquivo de áudio falso por instância; os testes que
// precisam de outra frequência sobem o próprio browser (ver tests/detect.spec.js).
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
    channel: 'msedge',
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
