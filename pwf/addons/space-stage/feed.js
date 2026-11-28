/**
 * Enhance a list of links with fresh entries from a same-origin JSON feed.
 * The server-rendered list content stays in place until entries arrive.
 */

const isWebLink = (value, base) => {
  try {
    return ['http:', 'https:'].includes(new URL(value, base).protocol);
  } catch {
    return false;
  }
};

/** Keep only complete entries with a web link and a readable date, newest first. */
export function normalizeFeed(items, base = 'https://example.invalid/') {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item && typeof item.title === 'string' && item.title && isWebLink(item.link, base))
    .map((item) => ({
      source: String(item.source || '').replace(/[^a-z0-9-]/gi, '').toLowerCase(),
      label: String(item.label || item.source || ''),
      title: item.title,
      link: String(item.link),
      date: new Date(item.date)
    }))
    .filter((item) => !Number.isNaN(item.date.getTime()))
    .sort((a, b) => b.date - a.date);
}

/** Render entries into a list element. Text is always inserted as text. */
export function renderFeed(list, items, { locale } = {}) {
  const documentRef = list.ownerDocument;
  const format = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const part = (tag, className, text) => {
    const node = documentRef.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  };
  list.replaceChildren(...items.map((item) => {
    const row = documentRef.createElement('li');
    row.className = 'pwf-feed__item';
    const source = part('span', 'pwf-feed__source', item.label);
    if (item.source) source.dataset.pwfFeedSource = item.source;
    const link = part('a', 'pwf-feed__title', item.title);
    link.href = item.link;
    link.target = '_blank';
    link.rel = 'noopener';
    const date = part('time', 'pwf-feed__date', format.format(item.date));
    date.dateTime = item.date.toISOString();
    row.append(source, link, date);
    return row;
  }));
}

/**
 * @param {HTMLElement} list
 * @param {object} options
 * @param {string} options.url same-origin JSON: [{source, label, title, link, date}]
 * @param {string} [options.locale]
 * @param {string} [options.errorText] shown only when the list has no entries yet
 * @param {typeof fetch} [options.fetch]
 * @returns {Promise<Array|null>} the entries, or null when nothing could be loaded
 */
export async function loadFeed(list, { url, locale, errorText = '', fetch: request = globalThis.fetch } = {}) {
  list.setAttribute('aria-busy', 'true');
  try {
    const response = await request(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`Feed request failed: ${response.status}`);
    const items = normalizeFeed(await response.json(), list.baseURI);
    if (!items.length) throw new Error('Feed is empty.');
    renderFeed(list, items, { locale });
    return items;
  } catch {
    if (errorText && !list.querySelector('a')) {
      const row = list.ownerDocument.createElement('li');
      row.className = 'pwf-feed__status';
      row.textContent = errorText;
      list.replaceChildren(row);
    }
    return null;
  } finally {
    list.removeAttribute('aria-busy');
  }
}
