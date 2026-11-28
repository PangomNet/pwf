# Markdown viewer

The Markdown viewer is PWF's first content module. It keeps documentation source
files readable and versionable while presenting them as normal content inside an
application shell. The reference route is
`examples/shell/document.html?doc=docs`.

## Security boundary

The renderer never assigns Markdown to `innerHTML`. It creates headings,
paragraphs, lists, quotes, code blocks, tables, and links through DOM APIs and
uses `textContent` for source text. The supported Markdown subset is intentional:
raw HTML is displayed as text instead of being executed.

Applications must allowlist document IDs and source URLs. The reference route
maps short IDs such as `standard` and `architecture` to known repository files;
the query string is never used as an arbitrary fetch path.

## Declarative loading

```html
<article
  class="pwf-markdown"
  data-pwf-markdown-src="/docs/getting-started.md"
  aria-busy="true"
>
  <p>Document is loading …</p>
</article>
```

```js
import { initMarkdownViewers } from '@pangom/pwf';

await initMarkdownViewers(document, {
  resolveLink(href) {
    return routeForKnownDocument(href) ?? href;
  }
});
```

`initMarkdownViewers(root, options)` initializes every
`[data-pwf-markdown-src]` below `root`. `loadMarkdownViewer(viewer, options)`
loads one element, while `renderMarkdown(markdown, target, options)` renders
already available text. A `fetcher` option can inject an application-specific
transport without changing the renderer.

## Links between documents

`createDocumentLinkResolver()` keeps links between documents inside the viewer.
It takes the same allowlist the application uses for loading, so a Markdown file
that links to another one needs no special syntax.

```js
import { createDocumentLinkResolver, initMarkdownViewers } from '@pangom/pwf';

const documents = {
  start: { source: '/docs/README.md' },
  setup: { source: '/docs/setup.md' },
  license: { source: '/LICENSE', raw: true }
};

await initMarkdownViewers(document, {
  resolveLink: createDocumentLinkResolver({
    documents,
    current: 'start',
    base: location.href,
    route: (id, { raw, fragment }) => `?doc=${id}${raw ? '&raw=1' : ''}${fragment}`
  })
});
```

| Link in the Markdown source | Opens |
| --- | --- |
| `setup.md` or `setup.md#install` | the document in the viewer, rendered |
| `setup.md?raw=true` or `setup.md?raw` | the document in the viewer, unrendered |
| any link to an entry with `raw: true` | unrendered |
| `#install` | the section on the same page |
| a file that is not in the list | the file itself |
| `https://…` written in the source | the target in a new tab |

### Showing a source unrendered

Use this for a file whose exact text matters or that the supported subset would
distort. Mark one link with `?raw=true`, or register the document with
`raw: true` so that no link can render it. `?raw=true` is the form GitHub uses
for raw files, and a static server ignores it, so the link stays valid outside
the viewer.

The unrendered view is a focusable `<pre>` with the class
`pwf-markdown__raw`; long lines scroll sideways. Set
`data-pwf-markdown-raw` on the viewer element, or call
`renderRawMarkdown(text, target)`. The reference route adds a switch between
the rendered page and its source.

### Anchors

Headings get the same anchors GitHub gives them (`headingSlug()`): lower case,
punctuation removed, spaces as hyphens, and `-1`, `-2` for repeats. "Toward
1.0" is `#toward-10`. Content arrives after the browser has looked for a
fragment, so scroll to `location.hash` once `initMarkdownViewers()` resolved.

## Supported source

- ATX headings (`#` through `######`) with stable generated IDs;
- paragraphs, unordered and ordered lists with indented continuation lines,
  block quotes, and horizontal rules;
- fenced code blocks and inline code;
- pipe tables;
- links, strong text, and emphasis.

Formatting nests, for example inline code inside a link label. Unsupported syntax
remains readable text. The module does not provide syntax
highlighting, execute embedded HTML, load remote assets, or persist anything.

## Navigation and failure behavior

The viewer belongs inside `.pwf-app__stage` and `.pwf-app__content`, so an
application's header, tabs, search, launcher, route accent, and footer remain in
place on every documentation route. Normal links point to the full shell route;
dynamic replacement is optional.

Keep a direct source link on the page. If loading fails, the module replaces the
viewer with an alert and that source link. Without JavaScript, the reference
page's `noscript` fallback also exposes the original file.

The module dispatches `pwf:markdown-ready` or `pwf:markdown-error` from the viewer
after an attempt. Error details stay on the event and are not inserted into page
content.

Relative Markdown links, root-relative application links, fragments, HTTP(S),
and mail links may pass through the injected resolver. Protocol-relative links
and every other scheme, including executable or local-file schemes, are reduced
to `#` before resolution.
