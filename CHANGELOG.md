# Changelog

How the parts are versioned: [docs/versioning.md](docs/versioning.md).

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
