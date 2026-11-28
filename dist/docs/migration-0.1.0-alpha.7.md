# Migrating to PWF 0.1.0-alpha.7

This guide is for applications that carry a copy of the PWF `dist` directory from
0.1.0-alpha.6.

## Update the copy

1. Replace the **whole** directory with the new `dist` content. `pwf.js` imports
   every module, including the new `preference-controls.js` and `shell.js`, so
   copying single files can break all enhancement.
2. Keep your license and provenance files. `dist` does not contain PWF's
   `LICENSE`; copy it next to the files and record the version and commit.
3. Make browsers load the new files. ES modules import each other without a
   version query, so a `?v=` on the entry file is not enough. Use a versioned
   directory name, or serve the directory with `Cache-Control: no-cache` so that
   browsers revalidate. A stale theme file was observed during development.

## Changes that apply without any code change

| Change | What to check |
| --- | --- |
| The secondary bar is sticky and wraps | Your own sticky elements and anchor targets need an offset below header **and** secondary bar; PWF's side navigation uses `6.5rem`. Remove local sticky overrides. |
| `.pwf-app` has one explicit grid column | Wide content now scrolls inside its container instead of widening the page. |
| The mobile selector shows a chevron instead of plus and minus | Delete rules for `.pwf-app__mobile-disclosure::before` and `::after`, and markup placed inside the element. |
| A backdrop click closes only when the press started there | Nothing. |
| `data-pwf-confirm-dirty` is core behavior | It also guards Escape and close buttons. The default question is English; put the text in your language into the attribute value. |
| Dialogs with `.pwf-dialog__body` focus the content first | Add `autofocus` where another target is intended. |
| First and last child margins in `.pwf-dialog__body` are removed | Check existing dialogs. |
| The preference controller remembers values without storage | Remove workarounds. A `persist: false` value is saved with the next persisted change. |
| Warning and danger button text uses `--pwf-color-on-warning` and `--pwf-color-on-danger` | A custom theme that replaces `--pwf-color-warning` or `--pwf-color-danger` should set the matching text color and check contrast. |
| Success button text uses `--pwf-color-on-success` instead of `--pwf-color-on-accent` | Custom themes that replace the success color should set it. |
| Increased contrast now wins over theme tokens | Check themes that set borders or muted text. |
| An explicit light scheme sets `color-scheme: light` | Native controls now stay light when the operating system is dark. |

## Repository layout

The sources moved into `pwf/` (core) and `pwf-w/` (web and server layer). The
layout of `dist/` is unchanged, so applications that copy the built files need no
change. Only builds that read source files directly (`src/`, `addons/`,
`schemas/`, `catalog/`, `integrations/`) must update those paths.

## Renamed Pangom theme

The ID `pangom` now belongs to the pangom.net design. The earlier violet glass
theme is `pangom-light` ("Pangom Light"; despite the name it supports light and
dark like every theme). To keep the previous appearance, load
`themes/pangom-light.css`, set `data-pwf-theme="pangom-light"`, and map stored
selections from `pangom` to `pangom-light` **once**, so that later choices of
the new theme are not rewritten.

## Renamed player themes

The former `panplay-*` packs and the artwork pack have new IDs, file names, and
names. The old files no longer exist, so update stylesheet links, theme catalogs,
`data-pwf-theme` values, **and stored user selections**. Update theme files
together with the core: they use `light-dark()` and now offer both color schemes
(Chrome or Edge 123, Firefox 120, Safari 17.5).

| Old ID | New ID |
| --- | --- |
| `panplay-default` | `the-player` |
| `panplay-light` | `lite` |
| `panplay-laut` | `loud` |
| `panplay-hc-dark` | `high-contrast` |
| `panplay-glass` | `glass` |
| `panplay-deepin` | `deepin` |
| `panplay-aqua` | `aqua` |
| `panplay-aero` | `aero` |
| `panplay-winxp` | `experience` |
| `panplay-win9x` | `chunky-90s` |
| `panplay-cosmo` | `metro` |
| `artwork-ostfriesland` | `artwork` |

`panplay-studio` keeps its ID. To keep the appearance a user had, map a stored old
ID to the new one **and** select that theme's original color scheme, listed in
[Player themes](player-themes.md); the former packs were locked to it.

## Optional replacements for local code

| Local code | PWF replacement |
| --- | --- |
| footer or dialog bindings for color scheme, scale, contrast | [Display controls](components/foundation.md#display-controls); keep your storage key so stored settings survive |
| a toolbar labelled `radiogroup` that uses pressed buttons | `.pwf-prefs` and `.pwf-segmented` with `role="group"` |
| own header dropdown scripts and styles | [Tab groups](components/shell.md#tab-groups) with `initShellMenus()` or `initShell()` |
| a hand-written PHP shell | [PHP renderer](components/shell.md#php-renderer) |
| own logo-and-name brand styles | `.pwf-app__brand--wordmark` |
| glass buttons | [Glass buttons](components/foundation.md#glass-buttons) |
| branded gradient tiles | [Showcase card](components/foundation.md#showcase-card) |
| own colored buttons or title bars | [Tint palette](components/foundation.md#tint-palette) |
| a bundled third-party animation library | [Motion Library](addons.md#motion-library); class names differ |
| own full-screen or form dialogs | [Framed dialog](components/foundation.md#framed-dialog) |
| a decorative heading font class | set `--pwf-font-display` and use `.pwf-display` |

Call `initShell()` **instead of** `initPwf()`; calling both binds dialogs twice.

## Verify

- Run `node scripts/check-shell.mjs <page URL>` from the PWF repository.
- Open each page type at desktop and phone width, in light and dark schemes.
- Open every dialog, scroll a long page with anchors, and open the mobile menu.
- Check the browser console for blocked inline scripts. The PHP renderer's
  default startup is an inline script; under a strict Content Security Policy
  pass `nonce`, or set `bootstrap` to `false` and add your own module to
  `scripts`.
- The PHP renderer needs PHP 8.0 or newer on the server.
