/**
 * FT-Loop — rotary knob control.
 *
 * One implementation for all three knobs: pointer drag (vertical, with Shift
 * for fine control), mouse wheel, arrow keys, Home/End, and double-click to
 * return to the default. The dial, the 270° arc and the ARIA slider value are
 * all kept in sync from a single quantised value.
 */

const CX = 64;
const CY = 64;
const ARC_R = 52;
const ARC_C = 2 * Math.PI * ARC_R;
const ARC_SWEEP = ARC_C * 0.75;
const START_ANGLE = -135;
const FULL_ANGLE = 270;

const DRAG_SPAN_PX = 190; // px of travel for the whole range
const TICK_COUNT = 20; // 21 ticks, 13.5° apart

function buildTicks(svg) {
  if (!svg || svg.childElementCount) return;
  const ns = 'http://www.w3.org/2000/svg';
  for (let i = 0; i <= TICK_COUNT; i++) {
    const angle = ((START_ANGLE + (FULL_ANGLE * i) / TICK_COUNT) * Math.PI) / 180;
    const major = i % 5 === 0;
    const r1 = 63.5;
    const r2 = major ? 56.5 : 59.5;
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', (CX + Math.sin(angle) * r1).toFixed(2));
    line.setAttribute('y1', (CY - Math.cos(angle) * r1).toFixed(2));
    line.setAttribute('x2', (CX + Math.sin(angle) * r2).toFixed(2));
    line.setAttribute('y2', (CY - Math.cos(angle) * r2).toFixed(2));
    if (major) line.classList.add('major');
    svg.appendChild(line);
  }
}

export function createKnob(root, options) {
  if (!root) throw new Error('createKnob: missing root element.');

  const {
    min = 0,
    max = 100,
    step = 1,
    value = min,
    defaultValue = value,
    arc = null,
    ticks = null,
    valueEl = null,
    unitEl = null,
    onChange = () => {},
    locked = false,
    format = null,
    keyStep = null
  } = options;

  buildTicks(ticks);

  const stepSize = Math.max(step, (max - min) / 1000);
  const keyDelta = keyStep ?? step;

  let current = quantize(value);
  let isLocked = Boolean(locked);
  let dragging = false;

  function quantize(raw) {
    const clamped = Math.min(max, Math.max(min, Number(raw) || 0));
    const snapped = min + Math.round((clamped - min) / stepSize) * stepSize;
    return Math.min(max, Math.max(min, Number(snapped.toFixed(6))));
  }

  function text() {
    if (format) return format(current);
    return { text: String(current), aria: String(current) };
  }

  function paint() {
    const p = max === min ? 0 : (current - min) / (max - min);
    const angle = START_ANGLE + FULL_ANGLE * p;

    const cap = root.querySelector('.knob-cap');
    if (cap) cap.style.setProperty('--angle', `${angle.toFixed(2)}deg`);

    if (arc) {
      const dash = Math.max(0, ARC_SWEEP * p);
      arc.style.strokeDasharray = `${dash.toFixed(2)} ${(ARC_C - dash).toFixed(2)}`;
    }

    const t = text();
    if (valueEl) valueEl.textContent = t.text;
    if (unitEl) unitEl.textContent = t.unit ?? unitEl.textContent;

    root.setAttribute('aria-valuenow', String(current));
    root.setAttribute('aria-valuetext', t.aria);
  }

  function commit(next, source, silent = false) {
    const q = quantize(next);
    if (q === current) {
      paint();
      return current;
    }
    current = q;
    paint();
    if (!silent) onChange(current, { source });
    return current;
  }

  // ------------------------------------------------------------------ pointer
  let startY = 0;
  let startValue = 0;
  let pointerId = null;

  function onPointerDown(event) {
    if (isLocked || (event.button > 0 && event.pointerType === 'mouse')) return;
    if (event.target.closest('button')) return;

    pointerId = event.pointerId;
    startY = event.clientY;
    startValue = current;
    dragging = true;
    root.classList.add('is-dragging');
    root.setPointerCapture?.(pointerId);
    event.preventDefault();
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  }

  function onPointerMove(event) {
    if (!dragging) return;
    if (pointerId !== null && event.pointerId !== pointerId) return;

    const span = event.shiftKey ? DRAG_SPAN_PX * 4 : DRAG_SPAN_PX;
    const delta = (startY - event.clientY) / span;
    commit(startValue + delta * (max - min), 'drag');
    event.preventDefault();
  }

  function onPointerUp() {
    if (!dragging) return;
    const id = pointerId;
    dragging = false;
    pointerId = null;
    root.classList.remove('is-dragging');
    if (id !== null) {
      try {
        root.releasePointerCapture(id);
      } catch {
        /* capture already gone */
      }
    }
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
  }

  // -------------------------------------------------------------------- wheel
  let wheelAcc = 0;

  function onWheel(event) {
    if (isLocked) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
    wheelAcc += event.deltaY * unit;
    const THRESHOLD = 34;
    while (wheelAcc <= -THRESHOLD) {
      wheelAcc += THRESHOLD;
      commit(current + keyDelta, 'wheel');
    }
    while (wheelAcc >= THRESHOLD) {
      wheelAcc -= THRESHOLD;
      commit(current - keyDelta, 'wheel');
    }
  }

  // ---------------------------------------------------------------- keyboard
  function onKeyDown(event) {
    if (isLocked) return;
    let handled = true;
    switch (event.key) {
      case 'ArrowUp':
      case 'ArrowRight':
        commit(current + (event.shiftKey ? keyDelta / 4 : keyDelta), 'keys');
        break;
      case 'ArrowDown':
      case 'ArrowLeft':
        commit(current - (event.shiftKey ? keyDelta / 4 : keyDelta), 'keys');
        break;
      case 'PageUp':
        commit(current + keyDelta * 5, 'keys');
        break;
      case 'PageDown':
        commit(current - keyDelta * 5, 'keys');
        break;
      case 'Home':
        commit(min, 'keys');
        break;
      case 'End':
        commit(max, 'keys');
        break;
      default:
        handled = false;
    }
    if (handled) event.preventDefault();
  }

  function onDoubleClick(event) {
    if (isLocked) return;
    event.preventDefault();
    commit(defaultValue, 'reset');
  }

  root.addEventListener('pointerdown', onPointerDown);
  root.addEventListener('wheel', onWheel, { passive: false });
  root.addEventListener('keydown', onKeyDown);
  root.addEventListener('dblclick', onDoubleClick);

  function setLocked(next) {
    const nextLocked = Boolean(next);
    if (isLocked === nextLocked) return;
    isLocked = nextLocked;
    root.classList.toggle('is-locked', isLocked);
    root.setAttribute('aria-disabled', String(isLocked));
    if (isLocked) {
      root.setAttribute('tabindex', '-1');
      root.blur?.();
    } else {
      root.setAttribute('tabindex', '0');
    }
  }

  setLocked(isLocked);
  paint();

  return {
    get value() {
      return current;
    },
    setValue(next, { silent = true } = {}) {
      return commit(next, 'api', silent);
    },
    setLocked,
    get locked() {
      return isLocked;
    },
    reset() {
      commit(defaultValue, 'reset');
    },
    destroy() {
      root.removeEventListener('pointerdown', onPointerDown);
      root.removeEventListener('wheel', onWheel);
      root.removeEventListener('keydown', onKeyDown);
      root.removeEventListener('dblclick', onDoubleClick);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    }
  };
}

export default createKnob;
