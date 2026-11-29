# Changelog

How the parts are versioned: [docs/versioning.md](docs/versioning.md).

## Unreleased

- The native calculator shows its High Contrast theme while the high-contrast
  mode of Windows is on.
- Native calculator fix: Alt and a digit no longer type the digit when they
  switch the mode.
- How the native calculator compares with the Windows 10 calculator, with
  conditions and limits: `pwf-x/apps/calculator.exe/COMPARISON.md`.
- Calculator: pastes whole calculations (`80×40`, `80:40`, parentheses in the
  scientific mode) and switches modes with Alt+1 to Alt+5.
- Calculator fix: in the standard mode, each further operator now completes the
  calculation before it, with its own history entry, as in the Windows
  calculator.
- The PWF Calculator also exists as a native Windows program in Rust, without
  HTML (`pwf-x/apps/calculator.exe/`), held to the results of the web version by
  parity tests.
- Calculator fix: changing the word size while an operator waited no longer
  breaks the programmer mode.
- The core lists its themes itself: `theme-catalog.js`, generated from the
  manifests, and `createThemePicker()` for theme and variant.
- Theme variant names in manifests are English now; `names.de` holds the German
  name (required by the schema).
- pwf-x starts with the PWF Calculator (`pwf-x/apps/calculator/`): standard,
  scientific, programmer, graphing, date calculation, and unit converters, with
  exact decimal arithmetic, German and English, installable as a web app.
- Theme fixes: Metro stays dark in the dark scheme; the Experience variants
  also color button rings and window frames.
- Rich form fields on top of native controls (`initForms()`, part of
  `initShell()`): combobox, date field, number field, file drop, and validation.
- The header's accent line doubles as loading bar (`initPageProgress()`, on by
  default in `initShell()`; never with reduced motion), and a fail-safe
  preloader.
- Configuration as `pwf.conf.json`, `.ini`, or `.xml`, read in the browser and
  by `pwf-w/php/config.php`; a settings panel for any page.
- New language module (`detectLanguage()`, `translateDocument()`,
  `initLanguageControls()`) and `pwf-w/php/language.php`.
- All examples are available in German and English.
- The launcher, media player, and Markdown viewer now speak English unless the
  page language is German.
- Links between documents stay in the Markdown viewer
  (`createDocumentLinkResolver()`); `?raw=true` or a `raw` entry shows a file
  unrendered, and the documentation route switches between both views.
- Heading anchors now match GitHub's, so `#section` links work in both places.
  Custom links to the former anchors need updating.
- Fixed: long titles and wide content no longer widen pages at 320 pixels;
  formatting inside link labels, local files opening in a new tab, and
  jumping to a section after loading.

## pwf 0.1.0-alpha.7 and pwf-w 0.1.0-alpha.1

Development state on `main`, not a tagged release. Upgrading from alpha.6:
[migration guide](docs/migration-0.1.0-alpha.7.md).

### Structure and documentation

- Three parts: `pwf/` (core), `pwf-w/` (web and server layer), and `pwf-x/`
  (executables, not started), released separately. `dist/` keeps its layout.
- [Design principles](docs/design-principles.md) with a guiding question and
  acceptance checks.
- [How AI is used in PWF](docs/ai-assistance.md).
- The way to 1.0 in the [roadmap](ROADMAP.md#toward-10).

### Shell and components

- Sticky secondary bar, tab groups with `initShellMenus()` and `initShell()`,
  contextual tab, and a wordmark brand.
- PHP shell renderer, canonical HTML template, and a frame check.
- Framed dialogs with title bar and optional full screen; safer backdrop closing
  and a guard for unsaved changes.
- Display controls for color scheme, scale, contrast, and motion; scale applies
  when the slider is released.
- Glass buttons, showcase cards, a 30-color tint palette, and motion utilities.

### Themes

- Twenty-six removable themes. Every theme and every variant works in light and
  dark; some offer further variants.
- The former player themes have new names (see the migration guide).
- `pangom` is now the pangom.net design; the earlier violet theme is
  `pangom-light`.

### Add-ons

- Motion Library with 97 effects.
- Space Stage for complete pages outside the application frame, with a rebuild
  of the pangom.net design as its example, and a WordPress feed adapter.

### Fixes

- Preferences keep their values without storage; an explicit light scheme and
  increased contrast win as intended.
- `playMotion()` also settles when no animation runs, for example on a hidden
  element.
- Long inline code no longer widens the documentation view at 320 pixels.

## 0.1.0-alpha.6

The original PWF concept, kept as the tag
[`v0.1.0-alpha.6`](https://github.com/PangomNet/pwf/tree/v0.1.0-alpha.6).
