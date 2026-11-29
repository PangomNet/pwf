/*
 * The unit converter without DOM or language. Rounding and the extra results
 * follow UnitConverter.cpp of microsoft/calculator (MIT License, Copyright (c)
 * Microsoft Corporation); like the original it computes with floating-point
 * numbers. The code is written for PWF.
 */
import { CATEGORIES } from './units-data.js';

const MAX_DIGITS = 15;
const OPTIMAL_DIGITS = 7;
/** How many other units are shown below the result, plus one for fun. */
const EXTRA_RESULTS = 2;

const FIVE_NINTHS = 0.55555555555555555555555555555556;
const TEMPERATURE = {
  'degrees-celsius': { 'degrees-fahrenheit': (v) => v * 1.8 + 32, kelvin: (v) => v + 273.15 },
  'degrees-fahrenheit': { 'degrees-celsius': (v) => (v - 32) * FIVE_NINTHS, kelvin: (v) => (v + 459.67) * FIVE_NINTHS },
  kelvin: { 'degrees-celsius': (v) => v - 273.15, 'degrees-fahrenheit': (v) => v * 1.8 - 459.67 }
};

export function convert(category, from, to, value) {
  if (from.id === to.id) return value;
  if (category.id === 'temperature') return TEMPERATURE[from.id][to.id](value);
  return value * (from.factor / to.factor);
}

const trim = (text) => (text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text);
const rounded = (value, places) => trim(value.toFixed(Math.min(100, places)));
const wholeDigits = (value) => (Math.abs(value) < 1 ? 1 : Math.floor(Math.log10(Math.abs(value))) + 1);
const typedDigits = (text) => text.replace(/[-.]/g, '').length;

/** The result as text, with "." as separator; typed is what was entered. */
export function formatResult(value, typed = '0') {
  if (!Number.isFinite(value)) return '0';
  if (wholeDigits(value) > MAX_DIGITS || (value !== 0 && Math.abs(value) < 1e-14)) {
    return value.toExponential(6).replace(/\.?0+e/, 'e');
  }
  if (value !== 0 && Math.abs(value) < 1e-6) return rounded(value, MAX_DIGITS);
  const digits = Math.max(OPTIMAL_DIGITS, Math.min(MAX_DIGITS, typedDigits(typed)));
  return rounded(value, Math.max(0, digits - wholeDigits(value)));
}

const closeness = (item) => Math.log10(Math.abs(item.value) || Number.MIN_VALUE);
const byCloseness = (a, b) => Math.abs(closeness(a)) - Math.abs(closeness(b)) || closeness(b) - closeness(a);

function extras(category, from, to, value) {
  const others = category.units
    .filter((unit) => unit.id !== from.id && unit.id !== to.id)
    .map((unit) => ({ unit, value: convert(category, from, unit, value) }))
    .sort(byCloseness)
    .map((item) => {
      const size = Math.abs(item.value);
      return { ...item, text: rounded(item.value, size < 100 ? 2 : size < 1000 ? 1 : 0) };
    });
  const visible = others.filter((item) => Number(item.text) !== 0 || category.negative);
  const serious = visible.filter((item) => !item.unit.whimsical).slice(0, EXTRA_RESULTS);
  const fun = others.find((item) => item.unit.whimsical && Number(item.text) !== 0);
  return fun ? [...serious, fun] : serious;
}

/** The preselection for a region: "us" or "metric". */
function preselection(category, region) {
  const pick = (side, fallback) => category.units.find((unit) => unit[side]?.includes(region)) || category.units[fallback];
  const from = pick('from', 0);
  const to = pick('to', category.units.length > 1 ? 1 : 0);
  return { from: from.id, to: to.id };
}

export function createConverter({ region = 'metric', category: first = CATEGORIES[0].id } = {}) {
  const chosen = new Map();
  let category;
  // The side being typed into; the other one shows the result.
  let active = 'from';
  let entry = '0';
  let fresh = true;

  const selection = () => chosen.get(category.id);
  const unit = (side) => category.units.find((item) => item.id === selection()[side]);
  const other = () => (active === 'from' ? 'to' : 'from');
  const result = () => convert(category, unit(active), unit(other()), Number(entry));

  function setCategory(id) {
    const found = CATEGORIES.find((item) => item.id === id);
    if (!found) return;
    category = found;
    if (!chosen.has(id)) chosen.set(id, preselection(found, region));
    active = 'from';
    entry = '0';
    fresh = true;
  }
  setCategory(CATEGORIES.some((item) => item.id === first) ? first : CATEGORIES[0].id);

  function type(change) {
    if (fresh) {
      entry = '0';
      fresh = false;
    }
    change();
  }

  return Object.freeze({
    setCategory,
    /** Choosing the unit of the other side swaps the two, as nobody converts a unit into itself. */
    setUnit(side, id) {
      if (!category.units.some((item) => item.id === id) || !['from', 'to'].includes(side)) return;
      selection()[side] = id;
    },
    /** Type into the other side; it starts with the value it shows. */
    activate(side) {
      if (side === active || !['from', 'to'].includes(side)) return;
      entry = formatResult(result(), entry);
      active = side;
      fresh = true;
    },
    digit(figure) {
      if (!/^\d$/.test(figure)) return;
      type(() => {
        if (entry === '0') entry = figure;
        else if (entry === '-0') entry = `-${figure}`;
        else if (typedDigits(entry) < MAX_DIGITS) entry += figure;
      });
    },
    decimal() {
      type(() => { if (!entry.includes('.')) entry += '.'; });
    },
    negate() {
      if (!category.negative || entry === '0') return;
      entry = entry.startsWith('-') ? entry.slice(1) : `-${entry}`;
      fresh = false;
    },
    backspace() {
      if (fresh) return;
      const rest = entry.slice(0, -1);
      entry = rest === '' || rest === '-' || rest === '-0' ? '0' : rest;
    },
    clearEntry() {
      entry = '0';
      fresh = true;
    },
    paste(text) {
      if (!/^-?\d+(\.\d+)?$/.test(text) || typedDigits(text) > MAX_DIGITS) return false;
      if (text.startsWith('-') && !category.negative) return false;
      entry = text;
      fresh = false;
      return true;
    },
    view() {
      const value = result();
      const texts = { [active]: entry, [other()]: formatResult(value, entry) };
      return {
        category,
        active,
        from: { unit: unit('from'), text: texts.from },
        to: { unit: unit('to'), text: texts.to },
        extras: Number(entry) === 0 && !category.negative ? [] : extras(category, unit(active), unit(other()), Number(entry))
      };
    }
  });
}
