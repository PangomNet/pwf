# Pangom Web Framework (PWF)

PWF is a free, modular web framework for accessible application interfaces. It
combines framework-owned design tokens and components with an optional Tailwind
CSS preset. Applications can use the complete download while shipping only the
modules and themes they need.

The repository is organized in three parts that are versioned separately:

| Part | What it is |
| --- | --- |
| [pwf](pwf/README.md) | the core: how interfaces are built and behave; works from static files |
| [pwf-w](pwf-w/README.md) | web and server layer; PHP is an optional adapter |
| [pwf-x](pwf-x/README.md) | applications; first one: the PWF Calculator as a [web app](pwf-x/apps/calculator/README.md) and as a [native Windows program](pwf-x/apps/calculator.exe/README.md) |

The first PWF concept stays available as the tag
[`v0.1.0-alpha.6`](https://github.com/PangomNet/pwf/tree/v0.1.0-alpha.6).

Parts of PWF are written with AI assistance, in particular Anthropic's Claude:
see [How AI is used in PWF](docs/ai-assistance.md).

The repository is in active alpha development. The current slices provide:

- namespaced design tokens and normal, wide, and fluid layouts;
- light/dark/automatic color schemes, increased contrast, reduced motion, and
  interface scaling;
- panels, buttons, forms, native dialogs, tabs, tables, loaders, and toasts;
- the removable `PWF Standard` theme, which faithfully carries the ONA Monitor
  interface language without ONA branding or application data, plus alternative
  themes and a JSON Schema contract;
- browser-native ES modules, an unminified CSS build, tests, and examples;
- an initial application shell with responsive page navigation, breadcrumbs,
  route accents, content cards, Monitor-style search, launcher and quick-settings
  overlays, footer, and a full settings-page pattern;
- a dependency-free safe Markdown viewer that keeps documentation subpages in
  the complete application design;
- a unified PWF Showcase with live component previews, code recipes, themed
  horizontal scroll rails, immediate search focus, and normal/wide/fluid views;
- status variants, cards, native dropdowns and accordions, list groups,
  pagination, input groups, switches, and functional persistent launcher pins.
- reusable navbars, nav variants, Heroes, stats, toolbars, avatars, media
  objects, steps, timelines, galleries, skeletons, empty states, and side sheets;
- an opt-in Space Stage add-on for complete pages outside the app frame, shown
  by a rebuild of the pangom.net design in `examples/pangom-site/`;
- twenty-six independently removable theme packs—including all eleven fixed
  designs of the PanPlay/oOPlay player, each in light and dark—plus an on-demand manager;
- a capability-gated add-on registry and the first separate Media Player package
  with native audio/video fallback, timeline, queue, and optional Media Session;
- rich form fields on top of native controls: searchable and multiple selects,
  a calendar date field, number buttons, a file drop, and in-page validation;
- the header line as loading bar, a fail-safe preloader, and one configuration
  file (JSON, INI, or XML) with an embeddable settings panel;
- language detection for German, English, or any other offered language, in
  the browser and in PHP; all examples are available in German and English;
- a PHP shell renderer with contextual tab and tab groups, a canonical HTML
  template, and a structural frame check;
- framed dialogs with title bar and optional full screen, footer display
  controls, glass buttons, and showcase cards;
- a 30-color tint palette for buttons and title bars, theme variants that each
  work in light and dark, and an opt-in motion library add-on.

Applications updating from alpha.6 should read the
[migration guide](docs/migration-0.1.0-alpha.7.md).

## Quick start

Build and test with Node.js 20 or newer:

```sh
npm run check
```

Serve the repository with any static web server and open
`examples/shell/index.html`. This is the canonical PWF Showcase and links to
live components, the complete settings route, and allowlisted Markdown sources
inside the same design. `examples/foundation/index.html` remains the deliberately
small shell-independent integration example. Both use ordinary links and
semantic HTML; JavaScript only enhances explicitly initialized modules.

### Serving through a local Apache

To open the working copy under an existing web root, such as XAMPP's `htdocs`,
link the repository instead of copying it. On Windows, a directory junction needs
no administrator rights (`mklink /D` creates a symbolic link and does):

```bat
mklink /J C:\xampp\htdocs\pwf C:\path\to\pwf
```

The showcase is then at `http://localhost/pwf/examples/shell/` and the PHP shell
demo at `http://localhost/pwf/examples/php/demo.php`. The repository's
`.htaccess` blocks `.git` and other repository metadata. Remove only the link
with `rmdir C:\xampp\htdocs\pwf`; do not delete it recursively.

PHP applications can render the whole page frame with the
[PHP shell renderer](docs/components/shell.md#php-renderer).

For Tailwind projects, add `tailwind.preset.cjs` to the application's presets
and include `pwf/src/tailwind.css` in its Tailwind input. PWF itself does not vendor
Tailwind or require it in the browser.

See [ARCHITECTURE.md](ARCHITECTURE.md), [ROADMAP.md](ROADMAP.md), and
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for project boundaries and
licensing.

## Relationship to ONA Monitor

PWF originated as ONA Monitor's interface and framework layer. The standalone
framework and ONA's embedded PWF integration now evolve independently and may
temporarily contain different features. Changes can move in either direction,
but reusable behavior belongs in PWF while ONA routes, data, branding, and
application policy stay behind a named adapter. The complete provenance,
versioning, synchronization, and ownership model is documented in
[PWF and ONA Monitor](docs/ona-monitor-relationship.md).

## Documentation

Start with the [design principles](docs/design-principles.md).

The [documentation index](docs/README.md) provides separate paths for people
learning PWF, application authors looking for recipes, and contributors needing
the behavioral contracts. In particular:

- [Framework behavior](docs/framework-behavior.md) explains what happens with
  and without JavaScript, where state lives, and how failure modes behave.
- [Foundation components](docs/components/foundation.md) documents semantic
  markup, enhancement hooks, accessibility, and theming for every current
  component.
- [Documentation system](docs/documentation-system.md) defines the required
  structure for future module documentation and the PWF-powered documentation
  site.
- [Add-ons and Media](docs/addons.md) explains removable feature packages,
  capability grants, and the first Media Player contract.
- [Space Stage](docs/space-stage.md) explains full pages with the animated sky,
  panels, classic view, feed, and console pages.
- [PWF and ONA Monitor](docs/ona-monitor-relationship.md) explains their shared
  history, independent versions, and bidirectional feature exchange.
