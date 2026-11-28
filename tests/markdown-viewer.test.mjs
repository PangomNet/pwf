import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile, readdir } from 'node:fs/promises';
import { createDocumentLinkResolver, headingSlug, renderMarkdown, renderRawMarkdown } from '../pwf/src/js/markdown-viewer.js';
import { DOCUMENTS, documentRoute } from '../examples/shell/documents.js';

const root = new URL('../', import.meta.url);
const page = new URL('examples/shell/document.html', root).href;

/** Just enough of a DOM to inspect what the renderer builds. */
function fakeDocument() {
  const node = (tag, text = '') => ({
    tag, text, children: [], dataset: {}, attributes: {},
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items.flatMap((item) => (item.tag === '#fragment' ? item.children : [item])); },
    removeAttribute() {},
    set textContent(value) { this.children = []; this.text = value; },
    get textContent() { return this.text + this.children.map((child) => child.textContent).join(''); },
    getAttribute(name) { return this[name] ?? null; }
  });
  return {
    createElement: (tag) => node(tag),
    createTextNode: (text) => node('#text', text),
    createDocumentFragment: () => node('#fragment')
  };
}

const find = (element, tag) => element.children.flatMap((child) => [...(child.tag === tag ? [child] : []), ...find(child, tag)]);

function withDocument(run) {
  const previous = globalThis.document;
  globalThis.document = fakeDocument();
  try {
    return run(globalThis.document.createElement('article'));
  } finally {
    globalThis.document = previous;
  }
}

test('heading anchors match the ones GitHub forms', () => {
  assert.equal(headingSlug('Toward 1.0'), 'toward-10');
  assert.equal(headingSlug('Moving an existing site onto the stage'), 'moving-an-existing-site-onto-the-stage');
  assert.equal(headingSlug('`playMotion()` & [links](x.md)'), 'playmotion--links');
  assert.equal(headingSlug('Über Maße'), 'über-maße');
  withDocument((target) => {
    renderMarkdown('## Same\n\n## Same', target);
    assert.deepEqual(find(target, 'h2').map((heading) => heading.id), ['same', 'same-1']);
  });
});

test('links between documents stay in the viewer, raw on request', () => {
  const resolve = createDocumentLinkResolver({ documents: DOCUMENTS, current: 'docs', base: page, route: documentRoute });
  assert.equal(resolve('design-principles.md'), './document.html?doc=principles');
  assert.equal(resolve('../ROADMAP.md#toward-10'), './document.html?doc=roadmap#toward-10');
  assert.equal(resolve('./components/shell.md?raw=true'), './document.html?doc=shell&raw=1');
  assert.equal(resolve('themes.md?raw'), './document.html?doc=themes&raw=1');
  assert.equal(resolve('../LICENSE'), './document.html?doc=license&raw=1');
  assert.equal(resolve('#here'), '#here');
  assert.equal(resolve('../examples/shell/index.html'), new URL('examples/shell/index.html', root).href);
  assert.equal(resolve('https://example.org/docs/themes.md'), 'https://example.org/docs/themes.md');
  assert.equal(resolve('not-listed.md'), new URL('docs/not-listed.md', root).href);
});

test('formatting nests, and only authored web addresses open a new tab', () => {
  withDocument((target) => {
    renderMarkdown('[`a.md` **now**](a.md) and [out](https://example.org/) and **see [b](b.md)**', target, { resolveLink: (href) => (href.startsWith('http') ? href : `http://localhost/${href}`) });
    const [local, external, nested] = find(target, 'a');
    assert.equal(local.textContent, 'a.md now');
    assert.equal(find(local, 'code').length, 1);
    assert.equal(local.target, undefined);
    assert.equal(external.target, '_blank');
    assert.equal(nested.textContent, 'b');
    assert.match(target.textContent, /^a\.md now and out and see b$/);
  });
});

test('the unrendered view keeps the source exactly', () => {
  withDocument((target) => {
    const source = '# Title\n\n<b>kept</b> [x](y.md)\n';
    renderRawMarkdown(source, target);
    assert.equal(target.textContent, source);
    assert.equal(find(target, 'h1').length + find(target, 'a').length, 0);
  });
});

async function markdownFiles(directory = '') {
  const found = [];
  for (const entry of await readdir(new URL(directory || '.', root), { withFileTypes: true })) {
    const path = directory + entry.name;
    if (entry.isDirectory()) {
      if (!['.git', '.claude', 'node_modules', 'dist', 'local', 'site-assets'].includes(entry.name)) found.push(...await markdownFiles(`${path}/`));
    } else if (entry.name.endsWith('.md')) found.push(path);
  }
  return found;
}

test('every repository document is readable in the viewer and its section links exist', async () => {
  const listed = new Map(Object.entries(DOCUMENTS).map(([id, item]) => [new URL(item.source, page).href, id]));
  for (const item of Object.values(DOCUMENTS)) await access(new URL(item.source, page));
  const anchors = new Map();
  const links = [];
  for (const path of await markdownFiles()) {
    const url = new URL(path, root).href;
    assert.ok(listed.has(url), `${path} is missing in examples/shell/documents.js`);
    const text = (await readFile(new URL(path, root), 'utf8')).replace(/\r\n/g, '\n').replace(/^```[\s\S]*?^```/gm, '');
    const seen = new Map();
    anchors.set(url, new Set([...text.matchAll(/^#{1,6}\s+(.+)$/gm)].map(([, heading]) => {
      const slug = headingSlug(heading);
      const count = seen.get(slug) || 0;
      seen.set(slug, count + 1);
      return count ? `${slug}-${count}` : slug;
    })));
    const prose = text.replace(/`[^`\n]*`(?!\]\()/g, '');
    for (const [, href] of prose.matchAll(/\]\(([^)\s]+)\)/g)) links.push({ path, url, href });
  }
  for (const { path, url, href } of links) {
    if (/^(https?|mailto):/.test(href)) continue;
    const target = new URL(href, url);
    if (!target.hash) continue;
    const file = target.href.slice(0, -target.hash.length).split('?')[0];
    if (!anchors.has(file)) continue;
    assert.ok(anchors.get(file).has(decodeURIComponent(target.hash.slice(1))), `${path} -> ${href}`);
  }
});

test('the documentation navigation only names known documents', async () => {
  const html = await readFile(new URL(page), 'utf8');
  for (const [, id, own] of html.matchAll(/href="\.\/document\.html\?doc=([a-z-]+)" data-document-id="([a-z-]+)"/g)) {
    assert.ok(Object.hasOwn(DOCUMENTS, id), id);
    assert.equal(own, id);
  }
});
