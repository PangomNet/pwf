const inlinePattern = /(\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*)/g;

function safeLink(href) {
  const value = href.trim();
  if (!value || value.startsWith('//')) return '#';
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^(?:https?|mailto):/i.test(value)) return '#';
  return value;
}

function appendInline(parent, source, resolveLink) {
  let cursor = 0;
  for (const match of source.matchAll(new RegExp(inlinePattern))) {
    parent.append(document.createTextNode(source.slice(cursor, match.index)));
    if (match[2] != null) {
      const link = document.createElement('a');
      const original = safeLink(match[3]);
      link.href = resolveLink?.(original) || original;
      appendInline(link, match[2], resolveLink);
      if (/^https?:/i.test(original)) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      parent.append(link);
    } else if (match[4] != null) {
      const code = document.createElement('code');
      code.textContent = match[4];
      parent.append(code);
    } else {
      const emphasis = document.createElement(match[5] != null ? 'strong' : 'em');
      appendInline(emphasis, match[5] ?? match[6], resolveLink);
      parent.append(emphasis);
    }
    cursor = match.index + match[0].length;
  }
  parent.append(document.createTextNode(source.slice(cursor)));
}

/**
 * The anchor of a heading, formed the way GitHub forms it, so that one
 * "#section" link works both in the repository and in the viewer.
 * @param {string} heading Markdown text of the heading
 */
export function headingSlug(heading) {
  return String(heading)
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '')
    .replace(/ /g, '-');
}

function uniqueId(heading, usedIds) {
  const base = headingSlug(heading) || 'section';
  let candidate = base;
  let suffix = 1;
  while (usedIds.has(candidate)) candidate = `${base}-${suffix++}`;
  usedIds.add(candidate);
  return candidate;
}

function isTableDivider(line) {
  return /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
}

function tableCells(line) {
  return line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
}

/**
 * Render a deliberately small, safe Markdown subset without inserting HTML.
 * Supported blocks: headings, paragraphs, lists, quotes, fenced code, rules,
 * and pipe tables. Inline links, code, strong, and emphasis are supported.
 */
export function renderMarkdown(markdown, target, options = {}) {
  if (!target) throw new TypeError('A Markdown target element is required.');
  const { resolveLink } = options;
  const lines = String(markdown).replace(/\r\n?/g, '\n').split('\n');
  const fragment = document.createDocumentFragment();
  const usedIds = new Set();
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) { index += 1; continue; }

    if (/^```/.test(line)) {
      const language = line.slice(3).trim();
      const content = [];
      index += 1;
      while (index < lines.length && !/^```/.test(lines[index])) content.push(lines[index++]);
      if (index < lines.length) index += 1;
      const pre = document.createElement('pre');
      const code = document.createElement('code');
      if (language) code.dataset.language = language;
      code.textContent = content.join('\n');
      pre.append(code);
      fragment.append(pre);
      continue;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const heading = document.createElement(`h${headingMatch[1].length}`);
      heading.id = uniqueId(headingMatch[2], usedIds);
      appendInline(heading, headingMatch[2], resolveLink);
      fragment.append(heading);
      index += 1;
      continue;
    }

    if (/^\s*(?:-{3,}|\*{3,})\s*$/.test(line)) {
      fragment.append(document.createElement('hr'));
      index += 1;
      continue;
    }

    if (line.includes('|') && index + 1 < lines.length && isTableDivider(lines[index + 1])) {
      const table = document.createElement('table');
      const head = document.createElement('thead');
      const headRow = document.createElement('tr');
      tableCells(line).forEach((value) => {
        const cell = document.createElement('th');
        cell.scope = 'col';
        appendInline(cell, value, resolveLink);
        headRow.append(cell);
      });
      head.append(headRow);
      table.append(head);
      index += 2;
      const body = document.createElement('tbody');
      while (index < lines.length && lines[index].includes('|') && lines[index].trim()) {
        const row = document.createElement('tr');
        tableCells(lines[index]).forEach((value) => {
          const cell = document.createElement('td');
          appendInline(cell, value, resolveLink);
          row.append(cell);
        });
        body.append(row);
        index += 1;
      }
      table.append(body);
      const scroll = document.createElement('div');
      scroll.className = 'pwf-table-scroll';
      scroll.append(table);
      fragment.append(scroll);
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quote = document.createElement('blockquote');
      const values = [];
      while (index < lines.length && /^>\s?/.test(lines[index])) values.push(lines[index++].replace(/^>\s?/, ''));
      const paragraph = document.createElement('p');
      appendInline(paragraph, values.join(' '), resolveLink);
      quote.append(paragraph);
      fragment.append(quote);
      continue;
    }

    const listMatch = line.match(/^\s*(?:([-+*])|(\d+)\.)\s+(.+)$/);
    if (listMatch) {
      const ordered = listMatch[2] != null;
      const list = document.createElement(ordered ? 'ol' : 'ul');
      while (index < lines.length) {
        const itemMatch = lines[index].match(/^\s*(?:([-+*])|(\d+)\.)\s+(.+)$/);
        if (!itemMatch || (itemMatch[2] != null) !== ordered) break;
        const item = document.createElement('li');
        const itemLines = [itemMatch[3]];
        index += 1;
        while (index < lines.length && /^\s{2,}\S/.test(lines[index]) &&
          !/^\s*(?:[-+*]|\d+\.)\s+/.test(lines[index])) {
          itemLines.push(lines[index].trim());
          index += 1;
        }
        appendInline(item, itemLines.join(' '), resolveLink);
        list.append(item);
      }
      fragment.append(list);
      continue;
    }

    const paragraphLines = [line.trim()];
    index += 1;
    while (index < lines.length && lines[index].trim() &&
      !/^(?:#{1,6}\s|```|>\s?|\s*(?:[-+*]|\d+\.)\s+)/.test(lines[index]) &&
      !(lines[index].includes('|') && index + 1 < lines.length && isTableDivider(lines[index + 1]))) {
      paragraphLines.push(lines[index].trim());
      index += 1;
    }
    const paragraph = document.createElement('p');
    appendInline(paragraph, paragraphLines.join(' '), resolveLink);
    fragment.append(paragraph);
  }

  target.replaceChildren(fragment);
  target.removeAttribute('aria-busy');
  return target;
}

/**
 * Show a source file exactly as written, without interpreting any Markdown.
 */
export function renderRawMarkdown(markdown, target) {
  if (!target) throw new TypeError('A Markdown target element is required.');
  const pre = document.createElement('pre');
  pre.className = 'pwf-markdown__raw';
  // Keyboard users need focus to scroll long lines.
  pre.tabIndex = 0;
  const code = document.createElement('code');
  code.textContent = String(markdown);
  pre.append(code);
  target.replaceChildren(pre);
  target.removeAttribute('aria-busy');
  return target;
}

/**
 * Build a resolveLink function that keeps links between known documents inside
 * the application's own viewer.
 *
 * A link to a known document becomes route(id, { raw, fragment }). It asks for
 * the unrendered source when it carries "?raw" or "?raw=true", or when the
 * document is registered with raw: true. Every other link resolves against the
 * current source and is otherwise left alone.
 *
 * @param {object} options
 * @param {Record<string, { source: string, raw?: boolean }>} options.documents
 *   the allowlist; sources are relative to base
 * @param {string} options.current id of the document being shown
 * @param {string} options.base address of the viewer page
 * @param {(id: string, request: { raw: boolean, fragment: string }) => string} options.route
 */
export function createDocumentLinkResolver({ documents, current, base, route }) {
  const ids = new Map(Object.entries(documents).map(([id, item]) => [new URL(item.source, base).href, id]));
  const currentSource = new URL(documents[current].source, base);
  return (href) => {
    if (href.startsWith('#')) return href;
    let url;
    try {
      url = new URL(href, currentSource);
    } catch {
      return href;
    }
    const file = new URL(url);
    file.search = '';
    file.hash = '';
    const id = ids.get(file.href);
    if (id === undefined) return url.href;
    return route(id, { raw: url.searchParams.has('raw') || documents[id].raw === true, fragment: url.hash });
  };
}

/**
 * Load and render the allowlisted source declared by data-pwf-markdown-src.
 * With data-pwf-markdown-raw the source is shown unrendered.
 */
export async function loadMarkdownViewer(viewer, options = {}) {
  if (!viewer) return false;
  const source = viewer.dataset.pwfMarkdownSrc;
  if (!source) return false;
  const fetcher = options.fetcher || globalThis.fetch?.bind(globalThis);
  if (!fetcher) throw new Error('No fetch adapter is available.');
  viewer.setAttribute('aria-busy', 'true');
  try {
    const response = await fetcher(source, { headers: { Accept: 'text/markdown, text/plain;q=0.9' } });
    if (!response.ok) throw new Error(`Markdown request failed with ${response.status}.`);
    const render = viewer.hasAttribute('data-pwf-markdown-raw') ? renderRawMarkdown : renderMarkdown;
    render(await response.text(), viewer, options);
    viewer.dispatchEvent(new CustomEvent('pwf:markdown-ready', { bubbles: true, detail: { source } }));
    return true;
  } catch (error) {
    viewer.removeAttribute('aria-busy');
    const message = document.createElement('div');
    message.className = 'pwf-markdown__fallback';
    message.setAttribute('role', 'alert');
    const german = /^de\b/i.test(viewer.closest?.('[lang]')?.getAttribute('lang') || '');
    const labels = {
      failed: german ? 'Das Dokument konnte nicht eingebettet geladen werden.' : 'The document could not be shown here.',
      openSource: german ? 'Quelldatei direkt öffnen.' : 'Open the source file.',
      ...options.messages
    };
    message.textContent = labels.failed;
    const link = document.createElement('a');
    link.href = source;
    link.textContent = ` ${labels.openSource}`;
    message.append(link);
    viewer.replaceChildren(message);
    viewer.dispatchEvent(new CustomEvent('pwf:markdown-error', { bubbles: true, detail: { source, error } }));
    return false;
  }
}

/** Initialize every declarative Markdown viewer below root. */
export function initMarkdownViewers(root = document, options = {}) {
  return Promise.all([...root.querySelectorAll('[data-pwf-markdown-src]')]
    .map((viewer) => loadMarkdownViewer(viewer, options)));
}
