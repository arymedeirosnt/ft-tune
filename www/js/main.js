import { createKnob } from './ui/knob.js';
import { MicEngine, audioErrorMessage } from './audio/mic.js';
import { TonePlayer } from './audio/tone.js';

/* ------------------------------------------------------------------ ajustes */

const SETTINGS_KEY = 'fttune.settings.v1';
const THEME_KEY = 'fttune.theme';
const MAX_HISTORY = 40;

const LETTERS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const SOLFEGE = ['Dó', 'Dó♯', 'Ré', 'Ré♯', 'Mi', 'Fá', 'Fá♯', 'Sol', 'Sol♯', 'Lá', 'Lá♯', 'Si'];

/* "name" é o rótulo do painel de afinações; "short" é o que cabe no mostrador. */
const PRESETS = [
  { id: 'guitar', name: 'Guitarra', short: 'Padrão', detail: 'E2 · A2 · D3 · G3 · B3 · E4', strings: [40, 45, 50, 55, 59, 64] },
  { id: 'dropd', name: 'Guitarra drop D', short: 'Drop D', detail: 'D2 · A2 · D3 · G3 · B3 · E4', strings: [38, 45, 50, 55, 59, 64] },
  { id: 'openg', name: 'Guitarra open G', short: 'Open G', detail: 'D2 · G2 · D3 · G3 · B3 · D4', strings: [38, 43, 50, 55, 59, 62] },
  { id: 'bass', name: 'Baixo 4 cordas', short: 'Baixo 4', detail: 'E1 · A1 · D2 · G2', strings: [28, 33, 38, 43] },
  { id: 'bass5', name: 'Baixo 5 cordas', short: 'Baixo 5', detail: 'B0 · E1 · A1 · D2 · G2', strings: [23, 28, 33, 38, 43] },
  { id: 'violin', name: 'Violino', short: 'Violino', detail: 'G3 · D4 · A4 · E5', strings: [55, 62, 69, 76] },
  { id: 'viola', name: 'Viola de arco', short: 'Viola', detail: 'C3 · G3 · D4 · A4', strings: [48, 55, 62, 69] },
  { id: 'cello', name: 'Cello', short: 'Cello', detail: 'C2 · G2 · D3 · A3', strings: [36, 43, 50, 57] },
  { id: 'ukulele', name: 'Ukulele', short: 'Ukulele', detail: 'G4 · C4 · E4 · A4', strings: [67, 60, 64, 69] },
  { id: 'cavaquinho', name: 'Cavaquinho', short: 'Cavaco', detail: 'D4 · G4 · B4 · D5', strings: [62, 67, 71, 74] },
];

const REFS = [415, 430, 432, 435, 438, 440, 441, 442, 443, 444, 445, 466];
const TOLS = [1, 2, 3, 4, 5, 6, 7, 8, 10];
const FINISHES = [
  { id: 'classic', name: 'Clássico', note: 'metal escovado, acento laranja' },
  { id: 'copper', name: 'Cobre', note: 'chapa de cobre envelhecida' },
  { id: 'graphite', name: 'Grafite', note: 'pintura fosca, linhas frias' },
  { id: 'midnight', name: 'Meia-noite', note: 'azul profundo, ponteiro claro' },
];

const DEFAULTS = {
  ref: 440,
  tol: 3,
  smooth: 55,
  mode: 'chromatic',
  preset: 0,
  auto: true,
  solfejo: false,
  inputId: '',
  finish: 'classic',
  toneOct: 4,
  toneVolume: 0.35,
};

const STATE_TEXT = {
  idle: 'EM ESPERA',
  listening: 'ESCUTANDO',
  tuned: 'AFINADO',
  flat: 'ABAIXO',
  sharp: 'ACIMA',
  hold: 'CONGELADO',
};

const STATE_MESSAGE = {
  idle: 'OUVIR PARA COMEÇAR',
  listening: 'TOQUE UMA CORDA',
  weak: 'SINAL FRACO — APROXIME O INSTRUMENTO',
  tuned: 'AFINADO',
  flat: 'ESTIQUE A CORDA',
  sharp: 'AFROUXE A CORDA',
  hold: 'LEITURA CONGELADA',
};

/* ------------------------------------------------------------------ helpers */

const $ = (id) => document.getElementById(id);
const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const midiOf = (freq, ref) => 69 + 12 * Math.log2(freq / ref);
const freqOf = (midi, ref) => ref * Math.pow(2, (midi - 69) / 12);
const centsBetween = (freq, target) => 1200 * Math.log2(freq / target);
const decimal = (value, digits) => value.toFixed(digits).replace('.', ',');

function centsText(cents) {
  const rounded = Math.round(cents);
  if (rounded === 0) return '0';
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)}`;
}

function noteParts(midi) {
  const index = ((midi % 12) + 12) % 12;
  return { index, octave: Math.floor(midi / 12) - 1, letter: LETTERS[index], solfege: SOLFEGE[index] };
}

function noteLabel(midi, solfejo) {
  const parts = noteParts(midi);
  return `${solfejo ? parts.solfege : parts.letter}${parts.octave}`;
}

function setText(node, text) {
  if (node && node.textContent !== text) node.textContent = text;
}

/* ------------------------------------------------------------------- estado */

function loadSettings() {
  const settings = { ...DEFAULTS };
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      for (const key of Object.keys(DEFAULTS)) {
        if (raw[key] !== undefined) settings[key] = raw[key];
      }
    }
  } catch {
    /* armazenamento indisponível: segue com os padrões */
  }
  settings.ref = clamp(Number(settings.ref) || DEFAULTS.ref, 415, 466);
  settings.tol = clamp(Math.round(Number(settings.tol) || DEFAULTS.tol), 1, 10);
  settings.smooth = clamp(Math.round(Number(settings.smooth) || DEFAULTS.smooth), 0, 100);
  settings.preset = clamp(Math.round(Number(settings.preset) || 0), 0, PRESETS.length - 1);
  settings.mode = settings.mode === 'instrument' ? 'instrument' : 'chromatic';
  settings.auto = settings.auto !== false;
  settings.solfejo = settings.solfejo === true;
  settings.finish = FINISHES.some((f) => f.id === settings.finish) ? settings.finish : 'classic';
  settings.toneOct = clamp(Math.round(Number(settings.toneOct) || 4), 2, 6);
  settings.toneVolume = clamp(Number(settings.toneVolume) || 0.35, 0, 1);
  settings.inputId = typeof settings.inputId === 'string' ? settings.inputId : '';
  return settings;
}

const settings = loadSettings();
const engine = new MicEngine();
const tone = new TonePlayer();

const state = {
  listening: false,
  hold: false,
  detection: null,
  display: null,
  level: 0,
  clarity: 0,
  string: 0,
  tunedSince: 0,
  tunedKey: '',
  lastSignal: 0,
};

const history = [];
const smoothBuffer = [];

const el = {
  pedal: $('pedal'),
  lcd: $('lcd'),
  stateText: $('lcd-state-text'),
  pitch: $('pitch'),
  note: $('pitch-note'),
  octave: $('pitch-oct'),
  cents: $('pitch-cents'),
  hz: $('pitch-hz'),
  target: $('pitch-target'),
  strings: $('strings'),
  gauge: $('lcd-gauge'),
  gaugeZone: $('gauge-zone'),
  gaugeTicks: $('gauge-ticks'),
  gaugeNeedle: $('gauge-needle'),
  ref: $('lcd-ref'),
  tol: $('lcd-tol'),
  preset: $('lcd-preset'),
  confidence: $('lcd-confidence'),
  progress: $('lcd-progress'),
  msg: $('lcd-msg'),
  meter: $('lcd-meter'),
  toast: $('toast'),
  micLed: $('mic-led'),
  listen: $('btn-listen'),
  mode: $('btn-mode'),
  presetBtn: $('btn-preset'),
  hold: $('btn-hold'),
  chipAuto: $('chip-auto'),
  chipSolfejo: $('chip-solfejo'),
  chipInput: $('chip-input'),
  chipRef: $('chip-ref'),
  chipMode: $('chip-mode'),
  chipModeLabel: $('chip-mode-label'),
  chipRefLabel: $('chip-ref-label'),
  chipTone: $('chip-tone'),
  chipHistory: $('chip-history'),
  chipPresets: $('chip-presets'),
  chipFinish: $('chip-finish'),
  chipFinishLabel: $('chip-finish-label'),
  helpBtn: $('help-btn'),
  themeToggle: $('theme-toggle'),
  refBtns: $('ref-btns'),
  tolBtns: $('tol-btns'),
  setSolfejo: $('set-solfejo'),
  setReset: $('set-reset'),
  toneNotes: $('tone-notes'),
  toneOct: $('tone-oct'),
  toneOctDown: $('tone-oct-down'),
  toneOctUp: $('tone-oct-up'),
  toneVol: $('tone-vol'),
  toneVolLabel: $('tone-vol-label'),
  toneStop: $('tone-stop'),
  toneStatus: $('tone-status'),
  histList: $('hist-list'),
  histClear: $('hist-clear'),
  histStatus: $('hist-status'),
  presetList: $('preset-list'),
  finishList: $('finish-list'),
  finishStatus: $('finish-status'),
  inputStatus: $('input-status'),
  inputList: $('input-list'),
  inputRefresh: $('input-refresh'),
  srNote: $('sr-note'),
};

const dialogs = {
  help: $('help-dialog'),
  input: $('input-dialog'),
  settings: $('settings-dialog'),
  tone: $('tone-dialog'),
  history: $('history-dialog'),
  presets: $('presets-dialog'),
  finish: $('finish-dialog'),
};

const chips = {
  input: el.chipInput,
  settings: el.chipRef,
  tone: el.chipTone,
  history: el.chipHistory,
  presets: el.chipPresets,
  finish: el.chipFinish,
};

/* --------------------------------------------------------------- mensagens */

let toastTimer = 0;

function toast(message, kind = 'info', ms = 2600) {
  if (!el.toast) return;
  el.toast.textContent = message;
  el.toast.dataset.kind = kind;
  el.toast.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('is-on'), ms);
}

function saveSettings(immediate = false) {
  clearTimeout(saveSettings.timer);
  const write = () => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      /* modo privado: a sessão continua, só não persiste */
    }
  };
  if (immediate) write();
  else saveSettings.timer = setTimeout(write, 250);
}

// Sair da página (ou trocar de app no celular) não pode perder a última escolha.
addEventListener('pagehide', () => saveSettings(true));

/* ------------------------------------------------------------------- knobs */

const knobs = createKnobs();

function createKnobs() {
  const knobRef = createKnob($('knob-ref'), {
    min: 415,
    max: 466,
    step: 0.5,
    value: settings.ref,
    defaultValue: DEFAULTS.ref,
    arc: $('arc-ref'),
    ticks: $('knob-ref').querySelector('.knob-ticks'),
    valueEl: $('val-ref'),
    unitEl: $('knob-ref').querySelector('.knob-value i'),
    format: (value) => ({ text: decimal(value, 1), aria: `${decimal(value, 1)} hertz`, unit: 'Hz' }),
    onChange: (value) => {
      settings.ref = value;
      applyReference();
      saveSettings();
    },
  });

  const knobTol = createKnob($('knob-tol'), {
    min: 1,
    max: 10,
    step: 1,
    value: settings.tol,
    defaultValue: DEFAULTS.tol,
    arc: $('arc-tol'),
    ticks: $('knob-tol').querySelector('.knob-ticks'),
    valueEl: $('val-tol'),
    unitEl: $('knob-tol').querySelector('.knob-value i'),
    format: (value) => ({
      text: String(Math.round(value)),
      aria: `mais ou menos ${Math.round(value)} cents`,
      unit: '¢',
    }),
    onChange: (value) => {
      settings.tol = Math.round(value);
      applyTolerance();
      saveSettings();
    },
  });

  const knobSmooth = createKnob($('knob-smooth'), {
    min: 0,
    max: 100,
    step: 5,
    value: settings.smooth,
    defaultValue: DEFAULTS.smooth,
    arc: $('arc-smooth'),
    ticks: $('knob-smooth').querySelector('.knob-ticks'),
    valueEl: $('val-smooth'),
    unitEl: $('knob-smooth').querySelector('.knob-value i'),
    format: (value) => ({
      text: String(Math.round(value)),
      aria: `${Math.round(value)} por cento de suavização`,
      unit: '%',
    }),
    onChange: (value) => {
      settings.smooth = Math.round(value);
      smoothBuffer.length = 0;
      saveSettings();
    },
  });

  return { knobRef, knobTol, knobSmooth };
}

/* ---------------------------------------------------------------- escala LCD */

const GAUGE = { cx: 120, cy: 110, radius: 90, span: 45 };

function gaugePoint(cents, radius) {
  const angle = (clamp(cents, -50, 50) / 50) * GAUGE.span * (Math.PI / 180);
  return [GAUGE.cx + Math.sin(angle) * radius, GAUGE.cy - Math.cos(angle) * radius];
}

function buildGaugeTicks() {
  if (!el.gaugeTicks || el.gaugeTicks.childElementCount) return;
  const ns = 'http://www.w3.org/2000/svg';
  for (let cents = -50; cents <= 50; cents += 5) {
    const major = cents % 25 === 0;
    const [x1, y1] = gaugePoint(cents, GAUGE.radius - 2);
    const [x2, y2] = gaugePoint(cents, GAUGE.radius - (major ? 14 : 7));
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', x1.toFixed(2));
    line.setAttribute('y1', y1.toFixed(2));
    line.setAttribute('x2', x2.toFixed(2));
    line.setAttribute('y2', y2.toFixed(2));
    if (major) line.classList.add('major');
    el.gaugeTicks.appendChild(line);
  }
}

function paintGaugeZone() {
  if (!el.gaugeZone) return;
  const [x0, y0] = gaugePoint(-settings.tol, GAUGE.radius);
  const [x1, y1] = gaugePoint(settings.tol, GAUGE.radius);
  el.gaugeZone.setAttribute(
    'd',
    `M${x0.toFixed(2)} ${y0.toFixed(2)}A${GAUGE.radius} ${GAUGE.radius} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`,
  );
}

/* ------------------------------------------------------------------ medidor */

function buildMeter() {
  if (!el.meter || el.meter.childElementCount) return;
  for (let i = 0; i < 14; i++) el.meter.appendChild(document.createElement('i'));
}

function paintMeter(level) {
  if (!el.meter) return;
  const bars = el.meter.children;
  const lit = Math.round(clamp(level, 0, 1) * bars.length);
  for (let i = 0; i < bars.length; i++) {
    const on = i < lit;
    bars[i].classList.toggle('on', on);
    bars[i].classList.toggle('hot', on && i >= bars.length - 3);
  }
  if (el.progress) el.progress.style.width = `${Math.round(clamp(level, 0, 1) * 100)}%`;
  if (el.micLed) el.micLed.dataset.on = String(state.listening && level > 0.02);
}

/* ------------------------------------------------------------ cordas no LCD */

function buildStrings() {
  if (!el.strings) return;
  el.strings.textContent = '';
  if (settings.mode !== 'instrument') return;
  const preset = PRESETS[settings.preset];
  preset.strings.forEach((midi, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'string';
    button.dataset.index = String(index);
    button.innerHTML = `<i></i><b>${noteLabel(midi, settings.solfejo)}</b>`;
    button.addEventListener('click', () => {
      state.string = index;
      if (settings.auto) {
        settings.auto = false;
        syncChips();
        saveSettings();
        toast('Corda escolhida à mão — AUTO desligado');
      }
      paintStrings();
    });
    el.strings.appendChild(button);
  });
  paintStrings();
}

function paintStrings() {
  if (!el.strings || !el.strings.childElementCount) return;
  const preset = PRESETS[settings.preset];
  const display = state.display;
  [...el.strings.children].forEach((node, index) => {
    const active = settings.mode === 'instrument' && index === state.string;
    const tuned = active && display && display.state === 'tuned';
    node.classList.toggle('is-on', active);
    node.classList.toggle('is-tuned', Boolean(tuned));
    node.setAttribute('aria-pressed', String(active));
    node.setAttribute(
      'aria-label',
      `Corda ${index + 1}: ${noteLabel(preset.strings[index], settings.solfejo)}`,
    );
  });
}

/* --------------------------------------------------------------- aplicação */

function applyReference() {
  setText(el.ref, `${decimal(settings.ref, 1)} Hz`);
  if (el.chipRefLabel) {
    const label = Number.isInteger(settings.ref) ? String(settings.ref) : decimal(settings.ref, 1);
    setText(el.chipRefLabel, `A=${label}`);
  }
  paintGaugeZone();
}

function applyTolerance() {
  setText(el.tol, `±${settings.tol} ¢`);
  paintGaugeZone();
}

function applyFinish() {
  el.pedal.dataset.finish = settings.finish;
  for (const node of el.finishList.querySelectorAll('.finish-swatch')) {
    node.setAttribute('aria-pressed', String(node.dataset.finish === settings.finish));
  }
  const finish = FINISHES.find((item) => item.id === settings.finish) || FINISHES[0];
  setText(el.finishStatus, `${finish.name} · ${finish.note}`);
  if (el.chipFinishLabel) setText(el.chipFinishLabel, finish.name.toUpperCase());
}

function syncChips() {
  el.chipAuto.setAttribute('aria-pressed', String(settings.auto));
  el.chipSolfejo.setAttribute('aria-pressed', String(settings.solfejo));
  for (const [name, chip] of Object.entries(chips)) {
    if (chip) chip.setAttribute('aria-pressed', String(Boolean(dialogs[name] && dialogs[name].open)));
  }
  el.hold.setAttribute('aria-pressed', String(state.hold));
  el.hold.classList.toggle('is-on', state.hold);
  el.listen.setAttribute('aria-pressed', String(state.listening));
  el.listen.classList.toggle('is-live', state.listening);
  el.pitch.classList.toggle('is-solfejo', settings.solfejo);
}

function paintPresetLabel() {
  const preset = PRESETS[settings.preset];
  setText(el.preset, settings.mode === 'instrument' ? (preset.short || preset.name).toUpperCase() : 'CROMÁTICO');
}

function paintChrome() {
  setText(el.stateText, STATE_TEXT[el.lcd.dataset.state] || STATE_TEXT.idle);
  applyReference();
  applyTolerance();
  paintPresetLabel();
  syncChips();
}

/* ---------------------------------------------------------------- leitura */

function resolveReading(freq) {
  const ref = settings.ref;
  if (settings.mode === 'instrument') {
    const targets = PRESETS[settings.preset].strings;
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < targets.length; i++) {
      const distance = Math.abs(centsBetween(freq, freqOf(targets[i], ref)));
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i;
      }
    }
    const current = clamp(state.string, 0, targets.length - 1);
    if (settings.auto) {
      const currentDistance = Math.abs(centsBetween(freq, freqOf(targets[current], ref)));
      // Troca de corda só quando a nova está claramente mais perto: evita
      // pular entre cordas vizinhas enquanto a nota ainda está assentando.
      state.string = best !== current && bestDistance + 25 < currentDistance ? best : current;
    } else {
      state.string = current;
    }

    const midi = targets[state.string];
    const targetFreq = freqOf(midi, ref);
    return {
      midi,
      targetFreq,
      cents: centsBetween(freq, targetFreq),
      octave: Math.floor(midi / 12) - 1,
      string: state.string,
    };
  }

  const midi = midiOf(freq, ref);
  const nearest = Math.round(midi);
  return {
    midi: nearest,
    targetFreq: freqOf(nearest, ref),
    cents: (midi - nearest) * 100,
    octave: Math.floor(nearest / 12) - 1,
    string: -1,
  };
}

function smoothValue(freq) {
  if (smoothBuffer.length) {
    const previous = smoothBuffer[smoothBuffer.length - 1];
    if (Math.abs(centsBetween(freq, previous)) > 160) smoothBuffer.length = 0;
  }
  smoothBuffer.push(freq);
  const window = 1 + Math.round((settings.smooth / 100) * 7);
  while (smoothBuffer.length > window) smoothBuffer.shift();
  const sorted = [...smoothBuffer].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/* ------------------------------------------------------------------ pintura */

function paintIdle() {
  el.lcd.dataset.state = 'idle';
  setText(el.stateText, STATE_TEXT.idle);
  setText(el.msg, STATE_MESSAGE.idle);
  setText(el.note, '–');
  setText(el.octave, '');
  setText(el.cents, '0');
  setText(el.hz, '0,0');
  setText(el.confidence, '—');
  setText(el.target, `${noteLabel(69, settings.solfejo)} · ${decimal(settings.ref, 1)} Hz`);
  el.gaugeNeedle.style.transform = 'rotate(0deg)';
  if (el.gauge) el.gauge.setAttribute('aria-label', 'Desvio em cents: sem leitura');
  paintMeter(0);
  paintStrings();
}

function paintWaiting() {
  el.lcd.dataset.state = 'listening';
  setText(el.stateText, STATE_TEXT.listening);
  setText(el.msg, state.level > 0.06 ? STATE_MESSAGE.weak : STATE_MESSAGE.listening);
  setText(el.note, '–');
  setText(el.octave, '');
  setText(el.cents, '0');
  setText(el.hz, '0,0');
  setText(el.confidence, '—');
  el.gaugeNeedle.style.transform = 'rotate(0deg)';
  if (el.gauge) el.gauge.setAttribute('aria-label', 'Desvio em cents: aguardando sinal');
  paintStrings();
}

let lastAnnounce = '';

function paintReading(now) {
  if (state.hold) {
    el.lcd.dataset.state = 'hold';
    setText(el.stateText, STATE_TEXT.hold);
    setText(el.msg, STATE_MESSAGE.hold);
    paintStrings();
    return;
  }

  if (!state.listening) {
    paintIdle();
    return;
  }

  const display = state.display;
  if (!display) {
    paintWaiting();
    return;
  }

  // Em modo instrumento a corda mais próxima pode estar a semitons de distância:
  // o número fica limitado a ±99 ¢ e a mensagem manda procurar outra corda.
  const rawCents = display.cents;
  const cents = clamp(rawCents, -99, 99);
  const tolerance = settings.tol;
  const inTune = Math.abs(cents) <= tolerance;
  const nextState = inTune ? 'tuned' : cents < 0 ? 'flat' : 'sharp';
  el.lcd.dataset.state = nextState;
  setText(el.stateText, STATE_TEXT[nextState]);
  setText(el.msg, Math.abs(rawCents) > 99 ? 'TOQUE OUTRA CORDA' : STATE_MESSAGE[nextState]);

  const parts = noteParts(display.midi);
  setText(el.note, settings.solfejo ? parts.solfege : parts.letter);
  setText(el.octave, String(parts.octave));
  setText(el.cents, centsText(cents));
  setText(el.hz, decimal(display.freq, 1));
  setText(el.confidence, `${Math.round(state.clarity * 100)} %`);
  setText(el.target, `${noteLabel(display.midi, settings.solfejo)} · ${decimal(display.targetFreq, 1)} Hz`);

  const angle = (clamp(cents, -50, 50) / 50) * GAUGE.span;
  el.gaugeNeedle.style.transform = `rotate(${angle.toFixed(2)}deg)`;
  if (el.gauge) {
    el.gauge.setAttribute(
      'aria-label',
      `Desvio de ${centsText(cents)} cents em relação a ${noteLabel(display.midi, false)}`,
    );
  }

  paintStrings();
  paintMeter(state.level);

  if (inTune) {
    if (!state.tunedSince) state.tunedSince = now;
    if (now - state.tunedSince > 400) {
      const key = `${display.midi}:${settings.preset}:${settings.mode}`;
      if (key !== state.tunedKey) {
        state.tunedKey = key;
        pushHistory(display, parts);
      }
    }
  } else {
    state.tunedSince = 0;
    state.tunedKey = '';
  }

  const label = `${settings.solfejo ? parts.solfege : parts.letter} ${parts.octave}`;
  const announcement = inTune
    ? `${label} afinado`
    : `${label} ${cents > 0 ? 'acima' : 'abaixo'} ${Math.abs(Math.round(cents))} cents`;
  if (announcement !== lastAnnounce) {
    lastAnnounce = announcement;
    if (el.srNote) el.srNote.textContent = announcement;
  }
}

/* ---------------------------------------------------------------- histórico */

function pushHistory(display, parts) {
  history.unshift({
    label: noteLabel(display.midi, settings.solfejo),
    hz: display.freq,
    cents: Math.round(display.cents),
    preset: settings.mode === 'instrument' ? PRESETS[settings.preset].name : 'Cromático',
    time: Date.now(),
  });
  if (history.length > MAX_HISTORY) history.pop();
  renderHistory();
}

function renderHistory() {
  if (!el.histList) return;
  el.histList.textContent = '';
  if (!history.length) {
    setText(el.histStatus, 'Nenhuma nota registrada.');
    return;
  }
  setText(el.histStatus, `${history.length} nota${history.length > 1 ? 's' : ''} nesta sessão.`);
  const fragment = document.createDocumentFragment();
  for (const entry of history) {
    const item = document.createElement('li');
    const moment = new Date(entry.time);
    const clock = `${String(moment.getHours()).padStart(2, '0')}:${String(moment.getMinutes()).padStart(2, '0')}`;
    item.innerHTML = `
      <span class="hist-note">${entry.label}</span>
      <span class="hist-meta"><b>${decimal(entry.hz, 1)} Hz</b> · ${centsText(entry.cents)} ¢ · ${entry.preset}</span>
      <span class="hist-time">${clock}</span>
    `;
    fragment.appendChild(item);
  }
  el.histList.appendChild(fragment);
}

/* ----------------------------------------------------------------- diálogos */

function openDialog(name) {
  const dialog = dialogs[name];
  if (!dialog) return;
  if (typeof dialog.showModal === 'function') {
    if (!dialog.open) dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }
  if (name === 'input') refreshInputs();
  if (name === 'history') renderHistory();
  if (name === 'tone') paintTone();
  if (name === 'settings') syncSettingsUi();
  syncChips();
}

function closeDialog(name) {
  const dialog = dialogs[name];
  if (!dialog || !dialog.open) return;
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
  syncChips();
}

function toggleDialog(name) {
  const dialog = dialogs[name];
  if (!dialog) return;
  if (dialog.open) closeDialog(name);
  else openDialog(name);
}

function wireDialogs() {
  for (const [name, dialog] of Object.entries(dialogs)) {
    if (!dialog) continue;
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) closeDialog(name);
    });
    dialog.addEventListener('close', () => {
      syncChips();
      if (name === 'tone') stopTone();
    });
    for (const node of dialog.querySelectorAll('[data-close]')) {
      node.addEventListener('click', () => closeDialog(name));
    }
  }

  if (el.helpBtn) el.helpBtn.addEventListener('click', () => openDialog('help'));

  for (const [name, chip] of Object.entries(chips)) {
    if (chip) chip.addEventListener('click', () => toggleDialog(name));
  }

  for (const link of document.querySelectorAll('[data-open]')) {
    const name = link.dataset.open;
    if (!dialogs[name]) continue;
    link.addEventListener('click', (event) => {
      event.preventDefault();
      openDialog(name);
    });
  }
}

/* -------------------------------------------------------------- calibração */

function buildRefButtons() {
  if (!el.refBtns || el.refBtns.childElementCount) return;
  for (const value of REFS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(value);
    button.dataset.ref = String(value);
    button.setAttribute('aria-label', `A4 em ${value} hertz`);
    button.addEventListener('click', () => {
      settings.ref = value;
      knobs.knobRef.setValue(value);
      applyReference();
      saveSettings();
      syncSettingsUi();
      toast(`A4 = ${value} Hz`);
    });
    el.refBtns.appendChild(button);
  }
}

function buildTolButtons() {
  if (!el.tolBtns || el.tolBtns.childElementCount) return;
  for (const value of TOLS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `±${value}`;
    button.dataset.tol = String(value);
    button.setAttribute('aria-label', `tolerância de mais ou menos ${value} cents`);
    button.addEventListener('click', () => {
      settings.tol = value;
      knobs.knobTol.setValue(value);
      applyTolerance();
      saveSettings();
      syncSettingsUi();
      toast(`Tolerância ±${value} ¢`);
    });
    el.tolBtns.appendChild(button);
  }
}

function syncSettingsUi() {
  if (el.refBtns) {
    for (const button of el.refBtns.children) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.ref) === Math.round(settings.ref)));
    }
  }
  if (el.tolBtns) {
    for (const button of el.tolBtns.children) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.tol) === settings.tol));
    }
  }
  el.setSolfejo.setAttribute('aria-pressed', String(settings.solfejo));
}

function wireSettings() {
  el.setSolfejo.addEventListener('click', () => {
    settings.solfejo = !settings.solfejo;
    syncSettingsUi();
    syncChips();
    buildStrings();
    applyReference();
    paintIdle();
    saveSettings();
    toast(settings.solfejo ? 'Notas em Dó Ré Mi' : 'Notas em C D E');
  });

  el.setReset.addEventListener('click', () => {
    settings.ref = DEFAULTS.ref;
    settings.tol = DEFAULTS.tol;
    settings.smooth = DEFAULTS.smooth;
    settings.solfejo = false;
    settings.auto = true;
    knobs.knobRef.setValue(DEFAULTS.ref);
    knobs.knobTol.setValue(DEFAULTS.tol);
    knobs.knobSmooth.setValue(DEFAULTS.smooth);
    applyReference();
    applyTolerance();
    syncChips();
    buildStrings();
    syncSettingsUi();
    saveSettings(true);
    paintIdle();
    toast('Ajustes restaurados');
  });
}

/* -------------------------------------------------------- tom de referência */

function paintTone() {
  if (!el.toneNotes) return;
  el.toneNotes.textContent = '';
  const octave = settings.toneOct;
  for (let index = 0; index < 12; index++) {
    const midi = (octave + 1) * 12 + index;
    const freq = freqOf(midi, settings.ref);
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.midi = String(midi);
    button.innerHTML = `<b>${noteLabel(midi, settings.solfejo)}</b><span>${decimal(freq, 1)} Hz</span>`;
    button.setAttribute('aria-label', `Tocar ${noteLabel(midi, settings.solfejo)} a ${decimal(freq, 1)} hertz`);
    button.setAttribute('aria-pressed', String(tone.playing && Math.round(tone.freq) === Math.round(freq)));
    button.addEventListener('click', () => playTone(midi));
    el.toneNotes.appendChild(button);
  }
  setText(el.toneOct, String(octave));
  setText(el.toneStatus, tone.playing ? `Tocando ${decimal(tone.freq, 2)} Hz` : 'Nenhum tom tocando.');
}

async function playTone(midi) {
  const freq = freqOf(midi, settings.ref);
  if (tone.playing && Math.round(tone.freq) === Math.round(freq)) {
    stopTone();
    return;
  }
  tone.setVolume(settings.toneVolume);
  try {
    await tone.play(freq);
  } catch {
    toast('Não foi possível tocar o tom', 'warn');
    return;
  }
  paintTone();
}

function stopTone() {
  tone.stop();
  paintTone();
}

function wireTone() {
  el.toneVol.addEventListener('input', () => {
    const value = Number(el.toneVol.value);
    settings.toneVolume = value / 100;
    tone.setVolume(settings.toneVolume);
    setText(el.toneVolLabel, `${value} %`);
    saveSettings();
  });
  el.toneStop.addEventListener('click', () => stopTone());
  el.toneOctDown.addEventListener('click', () => {
    settings.toneOct = clamp(settings.toneOct - 1, 2, 5);
    paintTone();
    saveSettings();
  });
  el.toneOctUp.addEventListener('click', () => {
    settings.toneOct = clamp(settings.toneOct + 1, 3, 6);
    paintTone();
    saveSettings();
  });
  el.toneVol.value = String(Math.round(settings.toneVolume * 100));
  setText(el.toneVolLabel, `${Math.round(settings.toneVolume * 100)} %`);
}

/* ---------------------------------------------------------------- afinações */

function wirePresets() {
  if (!el.presetList) return;
  el.presetList.textContent = '';
  PRESETS.forEach((preset, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'input-row';
    button.setAttribute('role', 'radio');
    button.dataset.index = String(index);
    button.setAttribute('aria-checked', String(index === settings.preset));
    button.innerHTML = `<b>${preset.name}</b><span>${preset.detail}</span>`;
    button.addEventListener('click', () => {
      setPreset(index);
      closeDialog('presets');
    });
    el.presetList.appendChild(button);
  });
}

function applyMode() {
  el.lcd.dataset.mode = settings.mode;
  const label = settings.mode === 'instrument' ? 'INSTRUMENTO' : 'CROMÁTICO';
  if (el.chipModeLabel) setText(el.chipModeLabel, label);
  if (el.chipMode) el.chipMode.setAttribute('aria-pressed', String(settings.mode === 'instrument'));
  paintPresetLabel();
  buildStrings();
}

function syncPresetRows() {
  [...el.presetList.children].forEach((button, index) => {
    button.setAttribute('aria-checked', String(index === settings.preset));
  });
}

function setPreset(index) {
  settings.preset = clamp(index, 0, PRESETS.length - 1);
  settings.mode = 'instrument';
  state.string = 0;
  syncPresetRows();
  applyMode();
  saveSettings();
  toast(`Afinação: ${PRESETS[settings.preset].name}`);
}

function toggleMode() {
  settings.mode = settings.mode === 'instrument' ? 'chromatic' : 'instrument';
  state.string = 0;
  applyMode();
  saveSettings();
  toast(settings.mode === 'instrument' ? `Afinação: ${PRESETS[settings.preset].name}` : 'Modo cromático');
}

function cyclePreset() {
  settings.preset = (settings.preset + 1) % PRESETS.length;
  settings.mode = 'instrument';
  state.string = 0;
  syncPresetRows();
  applyMode();
  saveSettings();
  toast(`Afinação: ${PRESETS[settings.preset].name}`);
}

/* --------------------------------------------------------------- acabamento */

function wireFinish() {
  if (!el.finishList) return;
  el.finishList.textContent = '';
  for (const finish of FINISHES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'finish-swatch';
    button.dataset.finish = finish.id;
    button.innerHTML = `<i></i>${finish.name}`;
    button.setAttribute('aria-pressed', String(finish.id === settings.finish));
    button.addEventListener('click', () => {
      settings.finish = finish.id;
      applyFinish();
      saveSettings();
    });
    el.finishList.appendChild(button);
  }
  applyFinish();
}

/* ------------------------------------------------------------------- escuta */

async function startListening() {
  if (state.listening) return;
  try {
    await engine.start(settings.inputId);
  } catch (error) {
    toast(audioErrorMessage(error), 'warn', 4200);
    setText(el.msg, 'SEM ACESSO AO MICROFONE');
    return;
  }
  state.listening = true;
  state.detection = null;
  state.display = null;
  state.tunedSince = 0;
  state.tunedKey = '';
  smoothBuffer.length = 0;
  syncChips();
  toast('Escutando — toque uma corda', 'ok');
}

function stopListening() {
  if (!state.listening) return;
  state.listening = false;
  engine.stop();
  state.detection = null;
  state.display = null;
  state.level = 0;
  state.clarity = 0;
  state.tunedSince = 0;
  state.tunedKey = '';
  smoothBuffer.length = 0;
  lastAnnounce = '';
  syncChips();
  paintIdle();
}

async function toggleListening() {
  if (state.listening) stopListening();
  else await startListening();
}

/* --------------------------------------------------------------------- loop */

let lastTick = 0;

function tick(now) {
  requestAnimationFrame(tick);
  if (!state.listening) return;
  if (now - lastTick < 33) return;
  lastTick = now;

  let reading = { level: 0, pitch: null };
  try {
    reading = engine.read();
  } catch {
    reading = { level: 0, pitch: null };
  }

  state.level = reading.level;

  if (reading.pitch && reading.pitch.clarity >= 0.55) {
    state.clarity = reading.pitch.clarity;
    state.detection = { freq: smoothValue(reading.pitch.freq) };
    state.lastSignal = now;
  } else if (now - state.lastSignal > 320) {
    state.detection = null;
    state.clarity = 0;
  }

  if (!state.hold) {
    if (state.detection) {
      const resolved = resolveReading(state.detection.freq);
      const cents = resolved.cents;
      state.display = {
        ...resolved,
        freq: state.detection.freq,
        state: Math.abs(cents) <= settings.tol ? 'tuned' : cents < 0 ? 'flat' : 'sharp',
      };
    } else {
      state.display = null;
    }
  }

  paintReading(now);
}

/* --------------------------------------------------------------------- tema */

function applyTheme(theme, { save = true } = {}) {
  const next = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', next === 'light' ? '#F7F5F2' : '#08080A');
  if (el.themeToggle) {
    el.themeToggle.setAttribute('aria-pressed', String(next === 'light'));
    el.themeToggle.setAttribute('aria-label', next === 'light' ? 'Ativar tema escuro' : 'Ativar tema claro');
    el.themeToggle.title = next === 'light' ? 'Tema escuro' : 'Tema claro';
  }
  if (save) {
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* sem armazenamento */
    }
  }
}

/* ------------------------------------------------------------------ entrada */

async function refreshInputs() {
  if (!el.inputList) return;
  el.inputList.textContent = '';
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
    setText(el.inputStatus, 'Este navegador não lista as entradas de áudio.');
    return;
  }

  let devices = [];
  try {
    devices = await navigator.mediaDevices.enumerateDevices();
  } catch {
    setText(el.inputStatus, 'Não foi possível ler as entradas de áudio.');
    return;
  }

  const inputs = devices.filter((device) => device.kind === 'audioinput');
  if (!inputs.length) {
    setText(el.inputStatus, 'Nenhuma entrada de áudio encontrada.');
    return;
  }

  const fallback = document.createElement('button');
  fallback.type = 'button';
  fallback.className = 'input-row';
  fallback.setAttribute('aria-checked', String(!settings.inputId));
  fallback.innerHTML = '<b>Padrão do sistema</b><span>padrão</span>';
  fallback.addEventListener('click', () => selectInput(''));
  el.inputList.appendChild(fallback);

  inputs.forEach((device, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'input-row';
    button.setAttribute('aria-checked', String(device.deviceId === settings.inputId));
    button.dataset.deviceId = device.deviceId;
    const name = device.label || `Entrada ${index + 1}`;
    button.innerHTML = `<b>${name}</b><span>entrada</span>`;
    button.addEventListener('click', () => selectInput(device.deviceId));
    el.inputList.appendChild(button);
  });

  const labelled = inputs.some((device) => device.label);
  setText(
    el.inputStatus,
    labelled
      ? `${inputs.length} entrada${inputs.length > 1 ? 's' : ''} disponível${inputs.length > 1 ? 'eis' : ''}.`
      : 'Permita o microfone para ver os nomes das entradas.',
  );
}

async function selectInput(deviceId) {
  settings.inputId = deviceId;
  saveSettings(true);
  for (const button of el.inputList.children) {
    button.setAttribute('aria-checked', String((button.dataset.deviceId || '') === deviceId));
  }
  toast('Entrada de áudio atualizada');
  closeDialog('input');
  if (state.listening) {
    stopListening();
    await startListening();
  }
}

/* ------------------------------------------------------------------ teclado */

function anyDialogOpen() {
  return Object.values(dialogs).some((dialog) => dialog && dialog.open);
}

function toggleHold() {
  state.hold = !state.hold;
  if (!state.hold) {
    state.tunedSince = 0;
    state.tunedKey = '';
  }
  syncChips();
  paintReading(performance.now());
  toast(state.hold ? 'Leitura congelada' : 'Leitura ao vivo');
}

function wireKeyboard() {
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = (event.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (anyDialogOpen()) return;

    if (event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      toggleListening();
      return;
    }
    switch (event.key.toLowerCase()) {
      case 'm':
        event.preventDefault();
        toggleMode();
        break;
      case 'a':
        event.preventDefault();
        cyclePreset();
        break;
      case 'h':
        event.preventDefault();
        toggleHold();
        break;
      case 'r':
        event.preventDefault();
        openDialog('settings');
        break;
      case '?':
        event.preventDefault();
        openDialog('help');
        break;
      default:
        break;
    }
  });
}

/* ------------------------------------------------------------------- botões */

function wireButtons() {
  el.listen.addEventListener('click', () => toggleListening());
  el.mode.addEventListener('click', () => toggleMode());
  el.presetBtn.addEventListener('click', () => cyclePreset());
  el.hold.addEventListener('click', () => toggleHold());

  el.chipMode.addEventListener('click', () => toggleMode());

el.chipAuto.addEventListener('click', () => {
    settings.auto = !settings.auto;
    syncChips();
    saveSettings();
    toast(settings.auto ? 'Corda automática' : 'Escolha a corda no display');
  });

  el.themeToggle.addEventListener('click', () => {
    applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  });

  el.histClear.addEventListener('click', () => {
    history.length = 0;
    renderHistory();
    toast('Histórico limpo');
  });

  el.inputRefresh.addEventListener('click', () => refreshInputs());
}

/* --------------------------------------------------------------------- boot */

function boot() {
  buildGaugeTicks();
  buildMeter();
  paintGaugeZone();

  let savedTheme = null;
  try {
    savedTheme = localStorage.getItem(THEME_KEY);
  } catch {
    savedTheme = null;
  }
  applyTheme(savedTheme === 'light' ? 'light' : 'dark', { save: false });

  buildRefButtons();
  buildTolButtons();
  syncSettingsUi();
  wireSettings();
  wireDialogs();
  wirePresets();
  wireFinish();
  wireTone();
  wireButtons();
  wireKeyboard();

  applyMode();
  paintChrome();
  renderHistory();
  paintIdle();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  requestAnimationFrame(tick);
}

const nativePlatform =
  (window.Capacitor &&
    typeof window.Capacitor.isNativePlatform === 'function' &&
    window.Capacitor.isNativePlatform()) ||
  /^(capacitor|file):/.test(location.protocol);
if (nativePlatform) document.documentElement.classList.add('is-native');

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}

// Solta o microfone e o tom ao sair: nada fica segurando o aparelho.
window.addEventListener('pagehide', () => {
  engine.stop();
  tone.stop();
});
