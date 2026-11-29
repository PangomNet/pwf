/*
 * Date calculation. The order of the steps follows DateCalculationEngine of
 * microsoft/calculator (MIT License, Copyright (c) Microsoft Corporation); the
 * code is written for PWF. Dates are plain Gregorian days without a time zone.
 */
const DAY = 86400000;

/** The first day the original supports, and the last a date field can hold. */
export const FIRST_DATE = '1601-01-01';
export const LAST_DATE = '9999-12-31';
export const MAX_OFFSET = 999;

function utc(year, month, day) {
  const date = new Date(0);
  date.setUTCFullYear(year, month, day);
  return date;
}

/** @returns {Date|null} for an ISO day such as "2026-02-28" */
export function parseDay(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text));
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  const date = utc(year, month, day);
  return date.getUTCMonth() === month && date.getUTCDate() === day && text >= FIRST_DATE ? date : null;
}

const inRange = (date) => date >= utc(1601, 0, 1) && date <= utc(9999, 11, 31);
export const isoDay = (date) => date.toISOString().slice(0, 10);

const daysBetween = (from, to) => Math.round((to - from) / DAY);
const addDays = (date, count) => new Date(date.getTime() + count * DAY);
const daysInMonth = (year, month) => utc(year, month + 1, 0).getUTCDate();

/** The same day some months later; the 31st becomes the last day of a shorter month. */
function addMonths(date, count) {
  const total = date.getUTCFullYear() * 12 + date.getUTCMonth() + count;
  const year = Math.floor(total / 12);
  const month = total - year * 12;
  return utc(year, month, Math.min(date.getUTCDate(), daysInMonth(year, month)));
}

const STEPS = {
  years: (date, count) => addMonths(date, 12 * count),
  months: addMonths,
  weeks: (date, count) => addDays(date, 7 * count)
};

/**
 * The distance between two ISO days, in either order.
 * @returns {{ years: number, months: number, weeks: number, days: number, total: number }|null}
 */
export function difference(first, second) {
  const a = parseDay(first);
  const b = parseDay(second);
  if (!a || !b) return null;
  const [start, end] = a <= b ? [a, b] : [b, a];
  const total = daysBetween(start, end);
  const sizes = { years: 365, months: daysInMonth(start.getUTCFullYear(), start.getUTCMonth()), weeks: 7 };
  const found = {};
  let pivot = start;
  for (const [unit, step] of Object.entries(STEPS)) {
    // The largest number of whole steps that does not pass the end.
    let count = Math.floor(daysBetween(pivot, end) / sizes[unit]);
    while (count > 0 && step(pivot, count) > end) count -= 1;
    while (step(pivot, count + 1) <= end) count += 1;
    found[unit] = count;
    pivot = step(pivot, count);
  }
  return { ...found, days: daysBetween(pivot, end), total };
}

/**
 * Add or subtract years, months, and days. Adding applies the large units
 * first, subtracting the small ones.
 * @returns {string|null} an ISO day, or null when it leaves the supported range
 */
export function shift(start, { years = 0, months = 0, days = 0 }, { subtract = false } = {}) {
  let date = parseDay(start);
  if (!date) return null;
  const sign = subtract ? -1 : 1;
  const steps = [
    (value) => addMonths(value, sign * 12 * years),
    (value) => addMonths(value, sign * months),
    (value) => addDays(value, sign * days)
  ];
  for (const step of subtract ? steps.reverse() : steps) date = step(date);
  return inRange(date) ? isoDay(date) : null;
}
