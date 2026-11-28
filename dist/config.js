/**
 * The configuration of a PWF instance, like a small registry: how the interface
 * behaves and which of those choices visitors may change themselves. An operator
 * writes it as JSON, INI, or XML; all three mean the same.
 *
 * The browser reads this file, so it is public. Never put secrets into it.
 */

const choice = (values, fallback, more = {}) => ({ type: 'choice', values, default: fallback, ...more });
const flag = (fallback, more = {}) => ({ type: 'boolean', default: fallback, ...more });
const number = (min, max, fallback, more = {}) => ({ type: 'number', min, max, default: fallback, ...more });

/**
 * Every setting. delegable: the operator may hand it to visitors. userValues:
 * choices only a visitor may make, so that an operator can never override a
 * visitor's system wish for less motion or more contrast.
 */
export const SETTINGS = Object.freeze({
  'appearance.theme': { type: 'name', default: 'standard', delegable: true },
  'appearance.themeVariant': { type: 'name', default: '', delegable: true },
  'appearance.colorScheme': choice(['auto', 'light', 'dark'], 'auto', { delegable: true }),
  'appearance.contrast': choice(['auto', 'more'], 'auto', { delegable: true, userValues: ['auto', 'standard', 'more'] }),
  'appearance.motion': choice(['auto', 'reduce'], 'auto', { delegable: true, userValues: ['auto', 'full', 'reduce'] }),
  'appearance.scale': number(0.75, 1.5, 1, { delegable: true }),
  'appearance.layout': choice(['normal', 'wide', 'fluid'], 'normal', { delegable: true }),
  'shell.stickyHeader': flag(true),
  'shell.stickySubbar': flag(true),
  'shell.divider': flag(true),
  'progress.enabled': flag(true, { delegable: true }),
  'preloader.enabled': flag(true),
  'preloader.delay': number(0, 5000, 150),
  'preloader.minimum': number(0, 5000, 0),
  'preloader.maximum': number(1000, 30000, 8000),
  'language.available': { type: 'list', default: ['en', 'de'] },
  'language.fallback': { type: 'name', default: 'en' }
});

/** What visitors may change when a configuration does not say. */
export const DEFAULT_USER_SETTINGS = Object.freeze([
  'appearance.colorScheme', 'appearance.contrast', 'appearance.motion', 'appearance.scale'
]);

export const CONFIG_FORMATS = Object.freeze(['json', 'ini', 'xml']);

const NAME = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$|^$/;
const TRUE = ['true', '1', 'yes', 'on'];
const FALSE = ['false', '0', 'no', 'off'];

const asList = (value) => (Array.isArray(value) ? value : String(value).split(','))
  .map((item) => String(item).trim()).filter(Boolean);

/**
 * Check one value against its definition.
 * @returns {{ ok: true, value: unknown } | { ok: false }}
 */
export function coerceSetting(key, input, { fromUser = false } = {}) {
  const rule = Object.hasOwn(SETTINGS, key) ? SETTINGS[key] : null;
  if (!rule || input === null || input === undefined) return { ok: false };
  const text = String(input).trim();
  if (rule.type === 'boolean') {
    if (TRUE.includes(text.toLowerCase())) return { ok: true, value: true };
    return FALSE.includes(text.toLowerCase()) ? { ok: true, value: false } : { ok: false };
  }
  if (rule.type === 'number') {
    const value = Number(text);
    return text !== '' && Number.isFinite(value) && value >= rule.min && value <= rule.max ? { ok: true, value } : { ok: false };
  }
  if (rule.type === 'choice') {
    const allowed = (fromUser && rule.userValues) || rule.values;
    return allowed.includes(text) ? { ok: true, value: text } : { ok: false };
  }
  if (rule.type === 'list') {
    const items = asList(input);
    return items.length && items.every((item) => NAME.test(item)) ? { ok: true, value: items } : { ok: false };
  }
  return NAME.test(text) ? { ok: true, value: text } : { ok: false };
}

function parseIni(text) {
  const result = {};
  let section = null;
  text.split(/\r\n?|\n/).forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(';') || trimmed.startsWith('#')) return;
    const header = trimmed.match(/^\[([A-Za-z][\w-]*)\]$/);
    if (header) {
      section = header[1];
      result[section] ||= {};
      return;
    }
    const pair = trimmed.match(/^([A-Za-z][\w-]*)\s*=\s*(.*)$/);
    if (!pair || !section) throw new SyntaxError(`Invalid INI line ${index + 1}.`);
    result[section][pair[1]] = pair[2].replace(/^"(.*)"$|^'(.*)'$/, '$1$2');
  });
  return result;
}

// A deliberately small XML reader: elements and text only. Document type
// declarations, and with them external entities, are refused.
function parseXml(text) {
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new SyntaxError('Document type declarations are not allowed.');
  const source = text.replace(/<\?[\s\S]*?\?>|<!--[\s\S]*?-->/g, '');
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const decode = (value) => value.replace(/&(amp|lt|gt|quot|apos);/g, (match, name) => entities[name]);
  const root = { name: '', children: [], text: '' };
  const stack = [root];
  for (const [token, closing, name, attributes, selfClosing] of source.matchAll(/<(\/?)([A-Za-z][\w.-]*)((?:\s+[\w.:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|[^<]+|</g)) {
    const current = stack[stack.length - 1];
    if (name === undefined) {
      if (token === '<') throw new SyntaxError('Malformed XML.');
      current.text += decode(token);
    } else if (closing) {
      if (attributes || current.name !== name) throw new SyntaxError(`Unexpected </${name}>.`);
      stack.pop();
    } else {
      const node = { name, children: [], text: '' };
      current.children.push(node);
      if (!selfClosing) stack.push(node);
    }
  }
  if (stack.length !== 1 || root.children.length !== 1 || root.children[0].name !== 'pwf-config' || root.text.trim()) {
    throw new SyntaxError('Expected one <pwf-config> element.');
  }
  const result = {};
  for (const section of root.children[0].children) {
    result[section.name] ||= {};
    for (const entry of section.children) {
      // Repeated elements, such as <allow>, form a list.
      const previous = result[section.name][entry.name];
      const value = entry.text.trim();
      result[section.name][entry.name] = previous === undefined ? value : [].concat(previous, value);
    }
  }
  return result;
}

/** Parse the text of a configuration file into { section: { key: value } }. */
export function parseConfig(text, format) {
  const source = String(text).replace(/^﻿/, '');
  if (format === 'json') return JSON.parse(source);
  if (format === 'ini') return parseIni(source);
  if (format === 'xml') return parseXml(source);
  throw new RangeError(`Unknown configuration format: ${format}`);
}

/**
 * Turn parsed input into a complete configuration. Unknown or invalid entries
 * are reported and replaced by the default; they never stop the application.
 * @returns {{ values: Record<string, unknown>, user: string[], problems: string[] }}
 */
export function normalizeConfig(raw = {}) {
  const values = Object.fromEntries(Object.entries(SETTINGS).map(([key, rule]) => [key, Array.isArray(rule.default) ? [...rule.default] : rule.default]));
  const problems = [];
  let user = [...DEFAULT_USER_SETTINGS];
  for (const [section, entries] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
    if (section === '$schema') continue;
    if (!entries || typeof entries !== 'object') {
      problems.push(`"${section}" is not a section.`);
    } else if (section === 'user') {
      if (entries.allow === undefined) continue;
      user = [];
      for (const key of asList(entries.allow)) {
        if (Object.hasOwn(SETTINGS, key) && SETTINGS[key].delegable) user.push(key);
        else problems.push(`"${key}" cannot be handed to visitors.`);
      }
    } else {
      for (const [name, input] of Object.entries(entries)) {
        const key = `${section}.${name}`;
        const result = coerceSetting(key, input);
        if (result.ok) values[key] = result.value;
        else problems.push(Object.hasOwn(SETTINGS, key) ? `Invalid value for "${key}".` : `Unknown setting "${key}".`);
      }
    }
  }
  return { values, user: [...new Set(user)], problems };
}

/** The format a file name stands for, or '' when it names none. */
export function configFormat(url) {
  const extension = String(url).split(/[?#]/)[0].split('.').pop().toLowerCase();
  return CONFIG_FORMATS.includes(extension) ? extension : '';
}

/**
 * Load one configuration file. The application names it, for example
 * "pwf.conf.ini"; the other formats are not probed. On any failure the result
 * holds the defaults and says why.
 * @param {string} url
 * @param {{ format?: string, fetch?: typeof fetch }} [options]
 */
export async function loadConfig(url, { format = configFormat(url), fetch: request = globalThis.fetch } = {}) {
  try {
    const response = await request(url);
    if (!response.ok) throw new Error(`Configuration request failed with ${response.status}.`);
    return normalizeConfig(parseConfig(await response.text(), format));
  } catch (error) {
    return { ...normalizeConfig(), problems: [error.message] };
  }
}
