# FT-Tune

Afinador cromÃ¡tico de precisÃ£o da Flytech â€” a mesma linguagem visual do
[FT-Loop](../ft-loop), agora num pedal dedicado a afinar. Roda 100% no
dispositivo: o microfone nunca sai do navegador.

![FT-Tune no desktop](docs/shots/desktop.png)

## O que ele faz

- **DetecÃ§Ã£o em tempo real** com YIN (diferenÃ§a normalizada + interpolaÃ§Ã£o
  parabÃ³lica): nota, oitava, frequÃªncia e desvio em cents, com mediana de atÃ©
  8 leituras para estabilizar a agulha.
- **Modo cromÃ¡tico** para qualquer nota e **modo instrumento** com presets de
  guitarra, drop D, open G, baixo 4 e 5 cordas, violino, viola, cello, ukulele
  e cavaquinho â€” a corda mais prÃ³xima acende sozinha (AUTO) ou pode ser
  escolhida Ã  mÃ£o.
- **CalibraÃ§Ã£o** de A4 de 415 a 466 Hz (padrÃ£o de concerto 440, orquestras
  europeias 442/443) e **tolerÃ¢ncia** de Â±1 a Â±10 cents.
- **Mostrador** com nota gigante, desvio em cents, agulha com zona de tolerÃ¢ncia,
  medidor de sinal e mensagens de correÃ§Ã£o ("ESTIQUE A CORDA" / "AFROUXE A
  CORDA").
- **Tom de referÃªncia** (seno com volume e oitava) para afinar de ouvido.
- **HistÃ³rico** das notas afinadas na sessÃ£o e **HOLD** para congelar a leitura.
- Tema claro/escuro (o console permanece escuro), quatro acabamentos de metal,
  atalhos de teclado e leitura por leitor de tela.

## Como rodar

```bash
pnpm install
pnpm dev            # http://127.0.0.1:4175
```

O microfone sÃ³ Ã© liberado em `localhost`/HTTPS. Em `file://` o app abre, mas a
escuta fica indisponÃ­vel (o diÃ¡logo de entrada explica o motivo).

## Testes

```bash
pnpm test           # 24 testes: DSP, fluxo com microfone falso, UI, documentos e capturas
pnpm shots          # regrava docs/shots/*.png
```

O Playwright usa o Microsoft Edge jÃ¡ instalado (`channel: 'msedge'`) e entrega
`fixtures/a4-440.wav` como microfone falso, entÃ£o o teste de ponta a ponta
exercita `mediaDevices â†’ AudioContext â†’ YIN â†’ mostrador` de verdade.

## Estrutura

```
www/
  index.html          console, painÃ©is e conteÃºdo da pÃ¡gina
  styles.css          design system do FT-Loop + camada do afinador
  termos/             termos de uso (pÃ¡gina estÃ¡tica)
  privacidade/        polÃ­tica de privacidade (pÃ¡gina estÃ¡tica)
  pages.css           diagramaÃ§Ã£o de leitura das pÃ¡ginas de conteÃºdo
  js/main.js          estado, persistÃªncia, mostrador, diÃ¡logos, atalhos
  js/pages.js         sÃ³ o tema nas pÃ¡ginas de conteÃºdo
  js/audio/pitch.js   detector YIN (decimate, detectPitch, median)
  js/audio/mic.js     getUserMedia + AnalyserNode + leitura de quadro
  js/audio/tone.js    oscilador do tom de referÃªncia
  js/ui/knob.js       knob acessÃ­vel (arraste, roda, teclado)
  sw.js               service worker (offline, cache versionado)
scripts/              serve, Ã­cones, fixtures, empacotamento
tests/                pitch.spec, tune.spec, ui.spec, pages.spec, shots.spec
```

## Publicar

```bash
pnpm build:web      # dist/web/ft-tune/ + dist/ft-tune-web.zip
```

Suba o conteÃºdo de `dist/web/ft-tune/` para `public_html/ft-tune/`.
Para Android/iOS: `pnpm cap:sync` depois de configurar as plataformas.

## Limites conhecidos

- Cordas muito graves (abaixo de ~38 Hz) e instrumentos com muita percussÃ£o
  podem oscilar: usar HOLD ou aproximar o instrumento.
- A qualidade depende do microfone e do ruÃ­do da sala â€” nÃ£o hÃ¡ cancelamento de
  eco, e a calibraÃ§Ã£o Ã© por referÃªncia (sem aferiÃ§Ã£o absoluta).
- Nenhum Ã¡udio Ã© gravado ou enviado; o service worker cacheia apenas os arquivos
  do app.
