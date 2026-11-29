/** The window of the graphing mode: equations, variables, and the plot. */
import { EquationError, analyze, compileEquation, gridStep, sample } from './graph-math.js';

const MAX_EQUATIONS = 6;
/** Colors that read on light and dark; the dashes tell curves apart without them. */
const COLORS = ['#2f7de1', '#d9480f', '#2b8a3e', '#9c36b5', '#b08900', '#0b8794'];
const DASHES = [[], [9, 4], [3, 3], [12, 4, 3, 4], [6, 2], [2, 2, 8, 2]];
const HALF_WIDTH = 10;
const LIMITS = [1e-6, 1e7];

/**
 * @param {Element} root the view
 * @param {{ t: Function, language: 'de'|'en' }} context
 */
export function initGraphView(root, { t, language }) {
  const documentRef = root.ownerDocument;
  const $ = (selector) => root.querySelector(selector);
  const canvas = $('canvas');
  const list = $('[data-equations]');
  const sliders = $('[data-variables]');
  const features = $('[data-features]');
  const trace = $('[data-trace]');
  const values = {};
  let equations = [];
  let nextColor = 0;
  // The middle of the view and half its width in graph units; both axes share a scale.
  let center = [0, 0];
  let span = HALF_WIDTH;
  let pointer = null;
  let frame = 0;
  let analysisTimer = 0;

  const number = new Intl.NumberFormat(language === 'de' ? 'de-DE' : 'en-US', { maximumSignificantDigits: 6 });
  const write = (value) => number.format(Object.is(value, -0) ? 0 : value);

  const size = () => {
    const box = canvas.getBoundingClientRect();
    return { width: box.width, height: box.height };
  };
  function bounds() {
    const { width, height } = size();
    const unit = width / (2 * span) || 1;
    const halfHeight = height / unit / 2;
    return { width, height, unit, left: center[0] - span, right: center[0] + span, bottom: center[1] - halfHeight, top: center[1] + halfHeight };
  }
  const toScreen = (view, x, y) => [(x - view.left) * view.unit, (view.top - y) * view.unit];

  function draw() {
    frame = 0;
    const view = bounds();
    if (!view.width || !view.height) return;
    const ratio = globalThis.devicePixelRatio || 1;
    canvas.width = Math.round(view.width * ratio);
    canvas.height = Math.round(view.height * ratio);
    const pen = canvas.getContext('2d');
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    // The theme's colors, read from the plot box itself.
    const style = getComputedStyle(canvas);
    const ink = style.color;
    const grid = style.borderTopColor;
    pen.font = `12px ${style.fontFamily}`;

    const step = gridStep(2 * span, Math.max(4, view.width / 60));
    pen.lineWidth = 1;
    pen.strokeStyle = grid;
    pen.fillStyle = ink;
    pen.setLineDash([]);
    const [originX, originY] = toScreen(view, 0, 0);
    const labelY = Math.min(view.height - 6, Math.max(14, originY + 14));
    const labelX = Math.min(view.width - 36, Math.max(4, originX + 4));
    for (const [axis, low, high] of [['x', view.left, view.right], ['y', view.bottom, view.top]]) {
      for (let k = Math.ceil(low / step); k <= Math.floor(high / step); k += 1) {
        const value = k * step;
        const [x, y] = toScreen(view, axis === 'x' ? value : 0, axis === 'y' ? value : 0);
        pen.globalAlpha = k === 0 ? 1 : 0.45;
        pen.beginPath();
        if (axis === 'x') { pen.moveTo(x, 0); pen.lineTo(x, view.height); } else { pen.moveTo(0, y); pen.lineTo(view.width, y); }
        pen.strokeStyle = k === 0 ? ink : grid;
        pen.stroke();
        pen.globalAlpha = 0.8;
        if (k !== 0) pen.fillText(write(value), axis === 'x' ? x + 2 : labelX, axis === 'x' ? labelY : y - 3);
      }
    }
    pen.globalAlpha = 1;

    for (const equation of equations) {
      if (!equation.compiled) continue;
      const { axis, evaluate } = equation.compiled;
      const across = axis === 'y' ? [view.left, view.right, view.width] : [view.bottom, view.top, view.height];
      const range = axis === 'y' ? [view.bottom, view.top] : [view.left, view.right];
      const segments = sample((input) => evaluate(input, values), across[0], across[1], Math.ceil(across[2]), range);
      pen.strokeStyle = COLORS[equation.color];
      pen.lineWidth = 2.25;
      pen.setLineDash(DASHES[equation.color]);
      for (const segment of segments) {
        pen.beginPath();
        segment.forEach(([input, output], index) => {
          const [x, y] = toScreen(view, axis === 'y' ? input : output, axis === 'y' ? output : input);
          // Far outside points are pulled in, which keeps the canvas accurate.
          const clamp = (v, limit) => Math.max(-limit, Math.min(2 * limit, v));
          if (index) pen.lineTo(clamp(x, view.width), clamp(y, view.height));
          else pen.moveTo(clamp(x, view.width), clamp(y, view.height));
        });
        pen.stroke();
      }
    }
    pen.setLineDash([]);
    drawTrace(pen, view, ink);
  }

  /** The point of a curve under the pointer, when one is near. */
  function drawTrace(pen, view, ink) {
    if (!pointer) { trace.textContent = ''; return; }
    const at = [view.left + pointer[0] / view.unit, view.top - pointer[1] / view.unit];
    let best = null;
    equations.forEach((equation, index) => {
      if (!equation.compiled) return;
      const { axis, evaluate } = equation.compiled;
      const input = axis === 'y' ? at[0] : at[1];
      const output = evaluate(input, values);
      if (!Number.isFinite(output)) return;
      const point = axis === 'y' ? [input, output] : [output, input];
      const [x, y] = toScreen(view, ...point);
      const distance = Math.hypot(x - pointer[0], y - pointer[1]);
      if (distance < 40 && (!best || distance < best.distance)) best = { distance, point, screen: [x, y], index, color: equation.color };
    });
    if (!best) { trace.textContent = ''; return; }
    pen.fillStyle = COLORS[best.color];
    pen.strokeStyle = ink;
    pen.beginPath();
    pen.arc(best.screen[0], best.screen[1], 5, 0, 2 * Math.PI);
    pen.fill();
    pen.stroke();
    trace.textContent = t('graphPoint', { number: best.index + 1, x: write(best.point[0]), y: write(best.point[1]) });
  }

  const redraw = () => {
    if (!frame) frame = requestAnimationFrame(draw);
    clearTimeout(analysisTimer);
    analysisTimer = setTimeout(describe, 150);
  };

  /** The special points as text, for everyone who cannot or does not read the plot. */
  function describe() {
    const view = bounds();
    if (!view.width) return;
    const points = (found) => found.map((point) => `(${write(point.x)} | ${write(point.y)})`).join(', ');
    const items = equations.flatMap((equation, index) => {
      if (!equation.compiled) return [];
      const { axis, evaluate } = equation.compiled;
      const [from, to] = axis === 'y' ? [view.left, view.right] : [view.bottom, view.top];
      const found = analyze((input) => evaluate(input, values), from, to);
      const lines = [];
      if (axis === 'y') {
        lines.push(`${t('graphZeros')}: ${found.zeros.length ? found.zeros.map((point) => write(point.x)).join(', ') : t('graphNone')}`);
        if (found.yIntercept !== null) lines.push(`${t('graphIntercept')}: ${write(found.yIntercept)}`);
        if (found.minima.length) lines.push(`${t('graphMinima')}: ${points(found.minima)}`);
        if (found.maxima.length) lines.push(`${t('graphMaxima')}: ${points(found.maxima)}`);
      } else {
        lines.push(t('graphSideways'));
      }
      const item = documentRef.createElement('li');
      const title = documentRef.createElement('strong');
      title.textContent = t('graphEquationNumber', { number: index + 1 });
      item.append(title);
      for (const line of lines) {
        const row = documentRef.createElement('div');
        row.textContent = line;
        item.append(row);
      }
      return [item];
    });
    features.replaceChildren(...items);
  }

  function variablesInUse() {
    return [...new Set(equations.flatMap((equation) => equation.compiled?.parameters || []))].sort();
  }

  function renderSliders() {
    const names = variablesInUse();
    if (sliders.dataset.names === names.join()) return;
    sliders.dataset.names = names.join();
    sliders.replaceChildren(...names.map((name) => {
      if (!(name in values)) values[name] = 1;
      const label = documentRef.createElement('label');
      label.className = 'pwf-field';
      const caption = documentRef.createElement('span');
      caption.className = 'pwf-label';
      const slider = documentRef.createElement('input');
      Object.assign(slider, { type: 'range', min: -10, max: 10, step: 0.1, value: values[name], className: 'pwf-range' });
      const update = () => { caption.textContent = `${name} = ${write(values[name])}`; };
      slider.addEventListener('input', () => {
        values[name] = Number(slider.value);
        update();
        redraw();
      });
      update();
      label.append(caption, slider);
      return label;
    }));
  }

  function check(equation) {
    equation.compiled = null;
    equation.message.textContent = '';
    equation.input.removeAttribute('aria-invalid');
    try {
      equation.compiled = compileEquation(equation.input.value);
    } catch (error) {
      if (!(error instanceof EquationError)) throw error;
      if (error.code !== 'empty') {
        equation.message.textContent = t(`graphError_${error.code}`, { name: error.at });
        equation.input.setAttribute('aria-invalid', 'true');
      }
    }
    renderSliders();
    redraw();
  }

  function relabel() {
    equations.forEach((equation, index) => {
      equation.input.setAttribute('aria-label', t('graphEquationNumber', { number: index + 1 }));
      equation.remove.setAttribute('aria-label', t('graphRemove', { number: index + 1 }));
    });
    $('[data-add-equation]').disabled = equations.length >= MAX_EQUATIONS;
  }

  function addEquation(text = '') {
    if (equations.length >= MAX_EQUATIONS) return null;
    const used = new Set(equations.map((item) => item.color));
    while (used.has(nextColor % MAX_EQUATIONS)) nextColor += 1;
    const color = nextColor % MAX_EQUATIONS;
    nextColor += 1;
    const item = documentRef.createElement('li');
    const row = documentRef.createElement('div');
    row.className = 'pwf-calc__equation';
    const swatch = documentRef.createElement('span');
    swatch.className = 'pwf-calc__swatch';
    swatch.style.borderTop = `4px ${color === 0 ? 'solid' : color === 2 || color === 5 ? 'dotted' : 'dashed'} ${COLORS[color]}`;
    swatch.setAttribute('aria-hidden', 'true');
    const input = documentRef.createElement('input');
    Object.assign(input, { className: 'pwf-input', value: text, placeholder: 'y = x^2 - 4', autocomplete: 'off', spellcheck: false, maxLength: 300 });
    input.setAttribute('autocapitalize', 'off');
    const remove = documentRef.createElement('button');
    Object.assign(remove, { type: 'button', className: 'pwf-button pwf-button--quiet pwf-calc__icon', textContent: '×' });
    const message = documentRef.createElement('p');
    message.className = 'pwf-error';
    message.setAttribute('role', 'status');
    const equation = { color, input, remove, message, item, compiled: null };
    input.addEventListener('input', () => check(equation));
    remove.addEventListener('click', () => {
      equations = equations.filter((other) => other !== equation);
      item.remove();
      if (!equations.length) addEquation();
      relabel();
      renderSliders();
      redraw();
      equations[0].input.focus();
    });
    row.append(swatch, input, remove);
    item.append(row, message);
    list.append(item);
    equations.push(equation);
    relabel();
    check(equation);
    return equation;
  }

  function zoom(factor, anchor) {
    const view = bounds();
    const next = Math.min(LIMITS[1], Math.max(LIMITS[0], span * factor));
    if (anchor) {
      // The point under the pointer stays where it is.
      const at = [view.left + anchor[0] / view.unit, view.top - anchor[1] / view.unit];
      const ratio = next / span;
      center = [at[0] + (center[0] - at[0]) * ratio, at[1] + (center[1] - at[1]) * ratio];
    }
    span = next;
    redraw();
  }

  function pan(dx, dy) {
    center = [center[0] + dx, center[1] + dy];
    redraw();
  }

  const reset = () => {
    center = [0, 0];
    span = HALF_WIDTH;
    redraw();
  };

  const pointers = new Map();
  const position = (event) => {
    const box = canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  const gap = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  };
  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture?.(event.pointerId);
    pointers.set(event.pointerId, position(event));
  });
  canvas.addEventListener('pointermove', (event) => {
    const next = position(event);
    const last = pointers.get(event.pointerId);
    if (!last) {
      pointer = next;
      if (!frame) frame = requestAnimationFrame(draw);
      return;
    }
    if (pointers.size === 2) {
      const before = gap();
      pointers.set(event.pointerId, next);
      const after = gap();
      const [a, b] = [...pointers.values()];
      if (before > 0 && after > 0) zoom(before / after, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      return;
    }
    pointers.set(event.pointerId, next);
    const { unit } = bounds();
    pointer = null;
    pan(-(next[0] - last[0]) / unit, (next[1] - last[1]) / unit);
  });
  const release = (event) => pointers.delete(event.pointerId);
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => {
    pointer = null;
    if (!frame) frame = requestAnimationFrame(draw);
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    zoom(Math.exp(Math.sign(event.deltaY) * 0.18), position(event));
  }, { passive: false });
  canvas.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = span / 5;
    const keys = {
      ArrowLeft: () => pan(-step, 0), ArrowRight: () => pan(step, 0), ArrowUp: () => pan(0, step), ArrowDown: () => pan(0, -step),
      '+': () => zoom(0.8), '-': () => zoom(1.25), '0': reset
    };
    if (!keys[event.key]) return;
    event.preventDefault();
    event.stopPropagation();
    keys[event.key]();
  });

  $('[data-zoom="in"]').addEventListener('click', () => zoom(0.7));
  $('[data-zoom="out"]').addEventListener('click', () => zoom(1 / 0.7));
  $('[data-zoom="reset"]').addEventListener('click', reset);
  $('[data-add-equation]').addEventListener('click', () => addEquation()?.input.focus());

  new ResizeObserver(redraw).observe(canvas);
  // A new theme or color scheme means new colors.
  const repaint = () => setTimeout(redraw, 120);
  documentRef.documentElement.addEventListener('pwf:theme-change', repaint);
  documentRef.addEventListener('change', (event) => {
    if (event.target.matches?.('[data-pwf-pref], select[data-pwf-theme-variant-select]')) repaint();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', repaint);

  addEquation('y = x^2 - 4');

  return { show: redraw };
}
