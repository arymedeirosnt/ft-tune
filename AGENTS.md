# FT-Tune — instruções do projeto

Afinador cromático da Flytech. A interface segue o design system do FT-Loop;
este arquivo registra as decisões e as regras de manutenção.

## Regras

- **Nada de commit, push, APK ou deploy sem pedido explícito.** O usuário pede.
- **Todos os textos em pt-BR**, com a mesma voz do FT-Loop (direto, técnico, sem
  exclamação). Nomes de notas usam `C D E F G A B` por padrão e `Dó Ré Mi` no
  modo solfejo.
- **Arquivos UTF-8.** Use as ferramentas de edição (`edit`/`write`) ou
  `[IO.File]::WriteAllText` com `UTF8Encoding($false)`. Nunca `Get-Content |
  Set-Content` no PowerShell 5.1 — o encoding padrão é ANSI e corrompe acentos.
- **Git:** o `git` não está no PATH desta máquina; use
  `C:\projetos\.tools\git\cmd\git.exe`.
- **Node/pnpm** estão no PATH (`node 26`, `pnpm 11`).

## Design system (herdado do FT-Loop)

- Fonte canônica dos valores: `C:\projetos\flytech.dev\assets\css\styles.css`.
  A skill `flytech-design` (`C:\projetos\dsh-flytech-design`) explica o porquê.
- Tema escuro é o padrão; o claro é opt-in (`[data-theme="light"]`) e **não** se
  aplica ao console do pedal, que permanece escuro.
- Um único acento laranja (`--orange: #ff6b1a`, `--orange-hot/--orange-soft`).
  Nada de azul, verde ou roxo — inclusive nos estados "afinado".
- Três famílias: display (títulos), sans (texto), mono (rótulos, LCD, valores).
- Ícones em `currentColor`, grade 24; foco sempre visível; alvos ≥44 px;
  `prefers-reduced-motion` respeitado.

## Camadas do `www/styles.css`

1. Base do FT-Loop (ambient, stage, pedal, brand, LCD, knobs, feet, footer,
   chips, toast, help, responsivo, tema, entrada de áudio).
2. Camada do afinador, a partir de `/* leitura de afinação (FT-Tune) */`:
   `.pitch`, estados do LCD, `.lcd-gauge`, `.strings`, acentos de
   pedal, blocos dos painéis e acabamentos.
3. Ajustes de escala/orientação no fim do arquivo, sempre em `@media` — é onde
   o mostrador cresce em paisagem larga e onde os chips encolhem no telefone.

Ao mexer no mostrador, meça antes de achar: `pnpm shots` grava
`docs/shots/{desktop,mobile,landscape}.png` e os painéis.

## Áudio

- `pitch.js` é puro (sem DOM): recebe um quadro decimado e a taxa, devolve
  `{ freq, clarity, rms }` ou `null`. Qualquer mudança aqui precisa passar em
  `tests/pitch.spec.js` (440, 82,41, 329,63, 261,63 Hz, harmônicos e silêncio).
- `mic.js` desliga `echoCancellation`, `noiseSuppression` e `autoGainControl` —
  processamento do navegador deturpa o timbre e a estabilidade da leitura.
- `tone.js` usa rampas exponenciais para não estalar; o volume é do usuário.
- Nada de gravação, upload ou análise fora do dispositivo.

## Testes

```bash
pnpm test          # suite completa (Playwright + Edge instalado)
pnpm test:ui       # modo interativo
pnpm shots         # doc screenshots
```

- `tests/pitch.spec.js` — DSP sintético, sem microfone.
- `tests/tune.spec.js` — fluxo real com microfone falso (`fixtures/a4-440.wav`).
- `tests/ui.spec.js` — estrutura, atalhos, calibração, tema, acabamentos.
- `tests/pages.spec.js` — termos e privacidade: estrutura, tema e links.
- `tests/shots.spec.js` — capturas de tela em `docs/shots/`.

O CI (`.github/workflows/test.yml`) roda `pnpm test` em push/PR; localmente o
Playwright usa o Edge instalado, no CI o Chromium do Playwright.

## Publicação

- `pnpm build:web` gera `dist/web/ft-tune/` (e o zip com o prefixo `ft-tune/`)
  para upload manual em `public_html/ft-tune/`.
- Todo push em `main` dispara `.github/workflows/publish-deploy.yml`, que publica
  `dist/web/ft-tune/` na branch `deploy`; o Hostinger faz pull dessa branch.
  Não usar `force_orphan` — o pull de lá precisa ser fast-forward.
- `flytech.dev/ft-tune/` só muda depois desse pull: build local não publica.
- Deploy direto por SSH: `scripts/deploy-scp.mjs` (rsync `-az --delete`, com
  fallback para `scp`) roda no CI quando `HOSTINGER_SSH_KEY`, `HOSTINGER_SSH_HOST`
  e `HOSTINGER_SSH_USER` existem nos secrets, e localmente via `pnpm deploy:scp`
  lendo `.env.deploy`. A chave pública precisa estar autorizada no hPanel.

Persistência: `localStorage['fttune.settings.v1']` (a última escolha é gravada
no `pagehide`) e `localStorage['fttune.theme']`.

## Documentos legais

`www/termos/` e `www/privacidade/` são páginas estáticas com a diagramação de
leitura de `www/pages.css` (herdada do FT-Loop) e só o tema em `www/js/pages.js`.
Elas precisam continuar verdadeiras em relação ao código: se o app passar a
gravar áudio, enviar dados ou usar analytics, as duas páginas mudam de versão,
data e histórico antes do release.

## Pendências conhecidas

- Sem gravação de áudio nem exportação — se entrar, precisa de aviso de
  privacidade e teste de permissão.
- Afinação por batimento (beats) para instrumentos de corda dupla não existe.
- Não há `android/` nem `ios/` no repositório: `pnpm cap:sync` só depois de
  `cap add`.
