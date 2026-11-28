/**
 * Structural check for a rendered PWF application shell.
 *
 * A single missing </header> makes the header swallow the page and silently
 * breaks both sticky bars, so applications can run this against their output:
 *
 *   node scripts/check-shell.mjs page.html http://localhost/app/
 *
 * It is a focused tag-balance and frame check, not an HTML validator.
 */
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
// Elements whose end tag HTML lets authors omit.
const OPTIONAL_END = new Set(['li', 'p', 'dt', 'dd', 'option', 'optgroup', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th']);
const FRAME = [
  { name: 'header', tag: 'header', className: 'pwf-app__header' },
  { name: 'secondary bar', tag: 'div', className: 'pwf-app__subbar' },
  { name: 'main', tag: 'main', className: 'pwf-app__main' },
  { name: 'footer', tag: 'footer', className: 'pwf-app__footer' }
];

/** @returns {string[]} human-readable problems; empty when the frame is sound. */
export function checkShellMarkup(html) {
  const errors = [];
  const source = html
    .replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, ''))
    .replace(/(<(script|style|textarea|title)\b(?:[^>"']|"[^"]*"|'[^']*')*>)([\s\S]*?)(<\/\2\s*>)/gi,
      (_, open, name, body, close) => open + body.replace(/[^\n]/g, '') + close);
  const tags = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  const stack = [];
  const seen = [];
  const lineOf = (index) => source.slice(0, index).split('\n').length;

  for (const match of source.matchAll(tags)) {
    const [, closing, rawName, attributes] = match;
    const name = rawName.toLowerCase();
    const line = lineOf(match.index);
    if (!closing) {
      const classes = (/(?:^|\s)class\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attributes)?.slice(1).find((value) => value !== undefined) || '').split(/\s+/);
      const part = FRAME.find((entry) => entry.tag === name && classes.includes(entry.className));
      if (part) {
        const parent = stack.at(-1);
        seen.push(part.name);
        if (!parent || parent.name !== 'body') {
          errors.push(`Line ${line}: the shell ${part.name} must be a direct child of <body>, found inside <${parent?.name ?? 'nothing'}>.`);
        }
      }
      if (VOID.has(name) || attributes.trimEnd().endsWith('/')) continue;
      if (OPTIONAL_END.has(name) && stack.at(-1)?.name === name) stack.pop();
      stack.push({ name, line });
      continue;
    }
    if (VOID.has(name)) continue;
    const position = stack.findLastIndex((entry) => entry.name === name);
    if (position < 0) {
      errors.push(`Line ${line}: </${name}> has no matching start tag.`);
      continue;
    }
    for (const unclosed of stack.splice(position).slice(1)) {
      if (!OPTIONAL_END.has(unclosed.name)) {
        errors.push(`Line ${unclosed.line}: <${unclosed.name}> is not closed before </${name}> on line ${line}.`);
      }
    }
  }
  for (const unclosed of stack) {
    if (!OPTIONAL_END.has(unclosed.name)) errors.push(`Line ${unclosed.line}: <${unclosed.name}> is never closed.`);
  }
  for (const part of FRAME) {
    const count = seen.filter((name) => name === part.name).length;
    if (count !== 1) errors.push(`Expected exactly one shell ${part.name}, found ${count}.`);
  }
  const order = FRAME.map((part) => part.name);
  if (seen.length === order.length && seen.join() !== order.join()) {
    errors.push(`The shell frame must be ordered ${order.join(', ')}.`);
  }
  return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const targets = process.argv.slice(2);
  if (!targets.length) {
    console.error('Usage: node scripts/check-shell.mjs <file or URL> [...]');
    process.exit(2);
  }
  for (const target of targets) {
    let html;
    if (/^https?:\/\//i.test(target)) {
      const response = await fetch(target);
      if (!response.ok) {
        console.error(`${target}: HTTP ${response.status}`);
        process.exitCode = 1;
        continue;
      }
      html = await response.text();
    } else {
      html = await readFile(target, 'utf8');
    }
    const errors = checkShellMarkup(html);
    console.log(errors.length ? `${target}\n  ${errors.join('\n  ')}` : `${target}: shell frame is sound.`);
    if (errors.length) process.exitCode = 1;
  }
}
