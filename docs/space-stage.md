# Space Stage add-on

`pwf/addons/space-stage` builds complete pages outside the application frame: a
landing page with an animated sky, a planet menu, panels, a classic website view,
and console-style error pages. It is optional and removable. Nothing of it is part
of the core bundle.

It is colored by the active theme. The `pangom` theme reproduces the design of
pangom.net; every other theme works with the add-on's neutral planet colors. The
complete example is `examples/pangom-site/`.

```html
<link rel="stylesheet" href="pwf/pwf.css">
<link rel="stylesheet" href="pwf/themes/pangom.css">
<link rel="stylesheet" href="pwf/addons/space-stage/space-stage.css">
```

```js
import { initDialogs } from './pwf/pwf.js';
import { initSpaceScene, initStage } from './pwf/addons/space-stage/space-stage.js';

const scene = initSpaceScene(document.querySelector('.pwf-scene'), {
  globeCanvas: document.querySelector('.pwf-stage__globe canvas'),
  globeTexture: './earth.jpg',
  observer: { longitude: 10.45, latitude: 51.16 }
});
initDialogs(document);
const stage = initStage(document.querySelector('[data-pwf-stage]'), { scene });
```

Importing the modules changes nothing. Every initializer returns a controller or
cleanup function.

## Scene

`initSpaceScene(host, options)` fills an empty `.pwf-scene` element with two
nebulae, a star flight, drifting planet dots, the glow of the sun, daylight
dimming, and optional shooting stars.

```html
<div class="pwf-stage pwf-stage--grain">
  <div class="pwf-stage__sky"><div class="pwf-scene"></div></div>
  <div class="pwf-horizon pwf-stage__globe" aria-hidden="true"><canvas></canvas></div>
  <!-- hero and panels -->
</div>
```

| Option | Default | Meaning |
| --- | --- | --- |
| `intensity` | `'full'` | `'full'`, `'calm'` (slow, no flashes or shooting stars), or `'off'` (only gradients and globe) |
| `stars` | `260` | number of stars |
| `shootingStars` | `true` | an occasional shooting star in `full` |
| `now` | current time | `() => Date`; `dateAtUtcHour(14.5)` is useful for previews |
| `observer` | `{ longitude: 0, latitude: 45 }` | the place whose daylight the sky and globe show |
| `globeCanvas`, `globeTexture` | none | canvas of the globe and a same-origin equirectangular image |

The controller offers `setIntensity()`, `warp()`, `shoot()`, `refresh()`, and
`destroy()`. Call `refresh()` after showing a scene that was hidden. It refreshes
itself on resize and when the theme, color scheme, or motion preference changes.

Without `globeTexture`, or when the image cannot be loaded, a planet is generated
in the browser. The repository ships no imagery. A texture must be same-origin or
CORS-enabled, because its pixels are read. Rendering is a one-time computation per
size and sun position and repeats at most every five minutes.

**Accessibility and fallback:** the scene is decorative and `aria-hidden`.
Reduced motion, from the system or `data-pwf-motion="reduce"`, shows a still sky.
Without JavaScript only the CSS sky remains.

### Theme properties

| Property | Used for |
| --- | --- |
| `--pwf-scene-color-1` to `-4` | planet dots, orbit menu, wordmark letters, console rail |
| `--pwf-scene-highlight` | the splash line |
| `--pwf-scene-globe-night` | brightness of the night side, 0 to 1; higher in light mode |

Light mode is the day side: a pale sky with the same planets. Dark mode is deep
space.

## Stage

`initStage(root, options)` shows a hero with an orbit menu and one panel at a
time. The color of the open panel takes over the horizon, which also leads back.

```html
<div class="pwf-stage" data-pwf-stage>
  <div class="pwf-stage__world">
    <div class="pwf-stage__hero" data-pwf-stage-hero>
      <h1 class="pwf-stage__wordmark pwf-spectrum" aria-label="Orbit">
        <span aria-hidden="true">Or</span><span aria-hidden="true">bit</span>
      </h1>
      <p class="pwf-stage__tagline">Small things in orbit</p>
      <nav aria-label="Sections">
        <ul class="pwf-orbit">
          <li><a class="pwf-orbit__item" data-pwf-orb="1" href="#news">
            <span class="pwf-orbit__planet"><span class="pwf-orbit__label">News</span></span>
          </a></li>
        </ul>
      </nav>
    </div>
  </div>
  <section class="pwf-stage__panel" id="news" data-pwf-stage-panel data-pwf-orb="1" aria-labelledby="news-title">
    <a class="pwf-stage__back" href="#" data-pwf-stage-close>← back</a>
    <div class="pwf-stage__panel-inner">
      <p class="pwf-stage__kicker">News</p>
      <h2 id="news-title">What happened</h2>
      <p>Any PWF component works in here.</p>
    </div>
  </section>
  <a class="pwf-horizon pwf-stage__anchor" href="#" data-pwf-stage-anchor aria-hidden="true" tabindex="-1">
    <span class="pwf-horizon__label" data-pwf-stage-anchor-label></span>
  </a>
</div>
```

- Panels are addressed by the URL fragment, so links and the back button work.
- Escape closes a panel; keys 1 to 9 open the orbit entries. Both are ignored
  while a dialog is open or someone types in a field. Disable with
  `keyboard: false`.
- Opening a panel moves focus to its heading; closing returns it to the menu
  entry. A deep link does not move focus on page load. The hidden hero is inert.
- Dragging the hero tilts it and it springs back (`tilt: false` disables this).
  On screens lower than 36rem the hero scrolls instead.
- `scene.warp()` is called when a panel opens; `onChange(id)` reports the panel,
  `''` for the hero. A deep link calls it during `initStage`, so declare what the
  callback needs beforehand.
- The controller offers `open(id)`, `close()`, `current()`, and `destroy()`.

**Accessibility and fallback:** without JavaScript the hero is followed by all
sections as one ordinary page, and the orbit entries are fragment links. The
horizon anchor stays hidden. Orbit labels are real text.

### Menu

The menu is the core side sheet (`.pwf-sheet`, a native dialog) with the modifier
`.pwf-stage-menu`, opened with `data-pwf-dialog-open` from a `.pwf-burger` button
in `.pwf-stage__bar`. Because the button only works with JavaScript, keep it
`hidden` until `initDialogs` ran, and make sure the same destinations are
reachable in the page.

## Classic view

`.pwf-classic` presents the same content as a straightforward website: hero,
card grid, and footer. The add-on does not switch views by itself; the example
toggles two containers, keeps the choice in `?view=classic`, and calls
`scene.refresh()` on the way back. `initStage` stays quiet while its root is
hidden.

## Link feed

`loadFeed(list, { url, locale, errorText })` replaces the content of a
`.pwf-feed` list with entries from a same-origin JSON file:

```json
[{ "source": "news", "label": "News", "title": "…", "link": "https://…", "date": "2026-11-20T09:00:00" }]
```

Entries without a title, a web link, or a readable date are dropped, and titles
are inserted as text. If nothing can be loaded, the markup stays; an empty list
shows `errorText`. Color a source with
`[data-pwf-feed-source="news"] { --pwf-feed-source-color: … }`.

For WordPress sources, `pwf-w/php/wordpress-feed.php` creates this file on
your server, so visitors never contact the source sites:

```php
require __DIR__ . '/pwf/integrations/php/wordpress-feed.php';
\Pangom\Pwf\WordPressFeed::send([
    'news' => ['label' => 'News', 'site' => 'https://news.example.org/'],
], __DIR__ . '/cache/feed.json');
```

It caches for 15 minutes and serves an older cache when every source fails. Never
build sources or the cache path from request data.

## Console pages

`.pwf-console-page` with `.pwf-console` is a message panel with a colored rail,
made for 404 and 403 pages. Write the message and a working link into the HTML;
scripts only refine them. Set `--pwf-console-accent` on `.pwf-console` to change
its color.

```html
<main class="pwf-console-page">
  <div class="pwf-console">
    <div class="pwf-console__rail" aria-hidden="true">
      <span class="pwf-console__chip">SYS</span><span class="pwf-console__chip">404</span>
      <span class="pwf-console__chip"></span><span class="pwf-console__chip"></span>
    </div>
    <div class="pwf-console__panel" aria-live="polite">
      <p class="pwf-stage__kicker">404 · not found</p>
      <h1>There is nothing here.</h1>
      <div class="pwf-console__actions">
        <a class="pwf-console__button pwf-console__button--primary" href="/">To the start page</a>
      </div>
    </div>
  </div>
</main>
```

`initEscalation(button, { steps, onStep, onExhausted, finalLabel })` tells a
story one press at a time, and `.pwf-halt` is a full-screen finale. Give visitors
a way out of it.

A server may show an error page for any path. Use root-relative or absolute
asset URLs there.

## Helpers

- `pickLine(pool, { timeLine, timeChance })` picks a rotating tagline.
- `applyStrings(root, strings)` translates `data-pwf-i18n` text and
  `data-pwf-i18n-label` accessible names; missing keys keep the markup text.
- `sunPosition()`, `illumination()`, `describeSun()`, `daylightDimming()`.

## Moving an existing site onto the stage

The example reads `site-assets/config.json` if present (the folder is ignored by
Git). It can point to a stylesheet with `@font-face` rules, a globe texture, a
feed URL, translated strings, splash lines, error page texts, a sound, icons,
addresses, and the observer. Without it the example uses neutral demo content and
placeholder legal pages.

```json
{
  "stylesheet": "./site-assets/assets.css",
  "globeTexture": "./site-assets/earth.jpg",
  "feed": "./feed.php",
  "strings": "./site-assets/strings.json",
  "lines": "./site-assets/lines.json",
  "icons": { "ona": "./site-assets/ona.png" },
  "links": { "mail": "mailto:hello@example.org", "imprint": "/imprint.html" }
}
```

For production, move texts into the HTML so that search engines and visitors
without JavaScript see them, host fonts and imagery yourself after checking their
licenses, and replace the placeholder legal pages.
