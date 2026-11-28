# Loading bar and preloader

Two ways to show that something is loading. Both are enhancements: a page works
without them.

## Loading bar

The accent line below the application header doubles as the loading bar. While a
page loads, and again after a visitor follows a link to the next one, the part
not yet reached is dimmed, so the line a theme draws appears to fill up.

`initShell()` starts it, also on pages from the PHP renderer. Without the shell
helper:

```js
import { initPageProgress } from '@pangom/pwf';

const progress = initPageProgress(document);

// For work of your own; calls may overlap and share the bar.
progress.start();
try {
  await save();
} finally {
  progress.done();
}
```

- It starts when the module runs before the page finished loading, and on link
  clicks and form submissions that load another page of the same origin. Links to
  a fragment, a new tab, a download, or another site are ignored, as are events
  your own code canceled. `navigation: false` turns this off.
- The bar creeps toward the end and never claims to be done before it is.
  `set(0.5)` reports real progress.
- If the page is not replaced, for example after a download, it gives up after
  ten seconds. Returning with the back button resets it.
- It measures nothing: browsers do not tell a page how far the next one is.

The bar takes the thickness of the theme's line. Where a theme draws no visible
line, it shows a filled stroke instead (`--pwf-progress-fill`,
`--pwf-progress-height`). `--pwf-progress-rest` colors the part not yet reached.

**Accessibility and fallback:** with reduced motion, from the system or
`data-pwf-motion="reduce"`, the line stays as it is.
`data-pwf-page-progress="off"` on the root element, or the setting
`progress.enabled`, turns it off. The bar is `aria-hidden`; browsers already
announce page loads. For your own tasks, state the status in text as well.

## Preloader

A full-page cover for applications that need a moment before they are usable. Use
it sparingly: a server-rendered page is usually readable before a preloader would
disappear.

```html
<body>
  <div class="pwf-preloader" data-pwf-preloader>
    <div class="pwf-preloader__content">
      <span class="pwf-loader" aria-hidden="true"></span>
      <p role="status">Loading …</p>
    </div>
  </div>
```

```js
import { initPreloader } from '@pangom/pwf';

initPreloader(document);                       // leaves when the page has loaded
initPreloader(document, { ready: boot() });    // or when your promise settles
```

| Option | Default | Meaning |
| --- | --- | --- |
| `delay` | 150 ms | it appears only if loading takes longer |
| `minimum` | 0 ms | once visible, it stays at least this long |
| `maximum` | 8000 ms | it gives up after this time |

The controller offers `show()` and `hide()`.

**Accessibility and fallback:** delay and maximum are plain CSS, so a script that
fails can never lock the page. Where scripting is disabled, browsers supporting
`@media (scripting: none)` never show it; older ones show it until the maximum.
It covers content visually only; do not start dialogs or move focus underneath
it. Put your own logo inside `.pwf-preloader__content` if you like.
