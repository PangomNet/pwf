/** The texts of a demo page, as translateDocument() will look them up. */
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', shy: '\u00ad', middot: '·', rarr: '→', copy: '©' };
const decode = (text) => text
  .replace(/&#(\d+);/g, (match, code) => String.fromCodePoint(Number(code)))
  .replace(/&([a-z]+);/g, (match, name) => ENTITIES[name] ?? match);
const ATTRIBUTES = /\s(aria-label|aria-description|title|placeholder|alt|label|data-shell-search-text|data-pwf-groupbox|data-pwf-confirm-dirty|data-pwf-launcher-label|data-pwf-placeholder|data-pwf-description|data-pwf-error)="([^"]*)"/g;

export function demoStrings(html) {
  const page = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(<(script|style|pre|code|textarea)\b[^>]*>)[\s\S]*?<\/\2>/g, '$1</$2>')
    .replace(/<(\w+)\b[^>]*\stranslate="no"[^>]*>[\s\S]*?<\/\1>/g, '');
  const found = new Set();
  const add = (value) => {
    const key = decode(value).replace(/\s+/g, ' ').trim();
    if (/\p{L}{2}/u.test(key)) found.add(key);
  };
  for (const [token] of page.matchAll(/<[^>]*>|[^<]+/g)) {
    if (token[0] !== '<') add(token);
    else for (const [, , value] of token.matchAll(ATTRIBUTES)) add(value);
  }
  return [...found];
}
