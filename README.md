# FT-Tune

Afinador cromático de precisão da Flytech — a mesma linguagem visual do
[FT-Loop](https://github.com/arymedeirosnt/ft-loop), agora num pedal dedicado a
afinar. Roda 100% no dispositivo: o microfone nunca sai do navegador.

[![Testes](https://github.com/arymedeirosnt/ft-tune/actions/workflows/test.yml/badge.svg)](https://github.com/arymedeirosnt/ft-tune/actions/workflows/test.yml)

**[Ao vivo em flytech.dev/ft-tune →](https://flytech.dev/ft-tune/)**

![FT-Tune no desktop](docs/shots/desktop.png)

## O que ele faz

- **Detecção em tempo real** com YIN (diferença normalizada + interpolação
  parabólica): nota, oitava, frequência e desvio em cents, com mediana de até
  8 leituras para estabilizar a agulha.
- **Modo cromático** para qualquer nota e **modo instrumento** com presets de
  guitarra, drop D, open G, baixo 4 e 5 cordas, violino, viola, cello, ukulele
  e cavaquinho — a corda mais próxima acende sozinha (AUTO) ou pode ser
  escolhida à mão.
- **Calibração** de A4 de 415 a 466 Hz (padrão de concerto 440, orquestras
  europeias 442/443) e **tolerância** de ±1 a ±10 cents.
- **Mostrador** com nota gigante, desvio em cents, agulha com zona de tolerância,
  medidor de sinal e mensagens de correção ("ESTIQUE A CORDA" / "AFROUXE A
  CORDA").
- **Tom de referência** (seno com volume e oitava) para afinar de ouvido.
- **Histórico** das notas afinadas na sessão e **HOLD** para congelar a leitura.
- Tema claro/escuro (o console permanece escuro), quatro acabamentos de metal,
  atalhos de teclado e leitura por leitor de tela.
- **Termos de uso** e **política de privacidade** em páginas próprias, na
  diagramação de leitura do FT-Loop.

## Como rodar

```bash
pnpm install
pnpm dev            # http://127.0.0.1:4175
```

O microfone só é liberado em `localhost`/HTTPS. Em `file://` o app abre, mas a
escuta fica indisponível (o diálogo de entrada explica o motivo).

## Testes

```bash
pnpm test           # 24 testes: DSP, fluxo com microfone falso, UI, documentos e capturas
pnpm shots          # regrava docs/shots/*.png
```

O Playwright usa o Microsoft Edge já instalado (`channel: 'msedge'`); no CI o
`playwright.config.js` troca para o Chromium do Playwright automaticamente. Nos
dois casos `fixtures/a4-440.wav` entra como microfone falso, então o teste de
ponta a ponta exercita `mediaDevices → AudioContext → YIN → mostrador` de verdade.

`.github/workflows/test.yml` roda `pnpm test` em todo push e pull request contra
`main`; as capturas de `docs/shots` ficam como artefato da execução.

## Estrutura

```
www/
  index.html          console, painéis e conteúdo da página
  styles.css          design system do FT-Loop + camada do afinador
  termos/             termos de uso (página estática)
  privacidade/        política de privacidade (página estática)
  pages.css           diagramação de leitura das páginas de conteúdo
  js/main.js          estado, persistência, mostrador, diálogos, atalhos
  js/pages.js         só o tema nas páginas de conteúdo
  js/audio/pitch.js   detector YIN (decimate, detectPitch, median)
  js/audio/mic.js     getUserMedia + AnalyserNode + leitura de quadro
  js/audio/tone.js    oscilador do tom de referência
  js/ui/knob.js       knob acessível (arraste, roda, teclado)
  sw.js               service worker (offline, cache versionado)
scripts/              serve, ícones, fixtures, empacotamento
tests/                pitch.spec, tune.spec, ui.spec, pages.spec, shots.spec
```

## Publicar

O app vive em `https://flytech.dev/ft-tune/`, uma subpasta do domínio da agência.
Todo push em `main` dispara `.github/workflows/publish-deploy.yml`, que roda
`pnpm build:web` e publica `dist/web/ft-tune/` na branch `deploy` do repositório.
O Hostinger faz pull dessa branch para `public_html/ft-tune/` — o mesmo arranjo
do FT-Loop (sem `force_orphan`: o pull de lá precisa ser fast-forward).

```bash
pnpm build:web      # dist/web/ft-tune/ + dist/ft-tune-web.zip
```

O pacote mantém o prefixo `ft-tune/`: extraído dentro de `public_html/`, cai
exatamente onde a URL canônica espera. Serve tanto para o pull do Hostinger
quanto para upload manual pelo File Manager ou FTP.

### Cópia direta por SSH (SCP)

Com a chave SSH do Hostinger configurada, o mesmo workflow copia os arquivos
para `public_html/ft-tune/` depois do build — sem pull manual. Cadastre em
**Settings → Secrets and variables → Actions**:

| Secret | Exemplo |
|---|---|
| `HOSTINGER_SSH_KEY` | conteúdo da chave privada (`-----BEGIN OPENSSH PRIVATE KEY-----…`) |
| `HOSTINGER_SSH_HOST` | `123.45.67.89` (host do hPanel em SSH Access) |
| `HOSTINGER_SSH_USER` | `u123456789` |
| `HOSTINGER_SSH_PORT` | `65002` (opcional, é o padrão) |
| `HOSTINGER_SSH_PATH` | `public_html/ft-tune` (opcional, é o padrão) |

A chave pública correspondente precisa estar autorizada no hPanel
(**Avançado → Acesso SSH → Chaves SSH**). Sem os secrets, o passo é ignorado e
vale o caminho da branch `deploy`/zip.

Para publicar da máquina local, as mesmas variáveis podem ficar num
`.env.deploy` na raiz (fora do Git):

```bash
pnpm build:web
pnpm deploy:scp --dry-run   # mostra os comandos
pnpm deploy:scp             # rsync -az --delete (cai para scp se não houver rsync)
```

## Limites conhecidos

- Cordas muito graves (abaixo de ~38 Hz) e instrumentos com muita percussão
  podem oscilar: usar HOLD ou aproximar o instrumento.
- A qualidade depende do microfone e do ruído da sala — não há cancelamento de
  eco, e a calibração é por referência (sem aferição absoluta).
- Nenhum áudio é gravado ou enviado; o service worker cacheia apenas os arquivos
  do app.
