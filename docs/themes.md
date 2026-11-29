# Authoring a PWF theme

A theme is optional and removable. It must not define component structure or
required behavior. Its base contract overrides `--pwf-*` tokens under one
`[data-pwf-theme="theme-id"]` selector. A theme may add presentation-only rules
for public `.pwf-*` components when those rules are fully scoped below that same
theme selector. Such rules may change chrome, depth, borders, or typography, but
never markup requirements, focus visibility, or component behavior.

The bundled `standard` theme is the canonical PWF appearance and recreates the
ONA Monitor's proven shell language without its brand or content. All bundled
themes use the same contract, can be removed independently, and offer a light and
a dark variant. See `docs/design-standard.md` for the exact standard-theme values
and provenance.

| Group | Themes | Purpose |
| --- | --- | --- |
| core | `standard`, `quiet`, `high-contrast` | everyday basics |
| brand | `pangom`, `pangom-light` | house look; `pangom` is the pangom.net design with four accent variants, `pangom-light` the earlier violet glass design |
| media | `panplay-studio`, `the-player`, `lite`, `loud`, `gaming-daddy` | media and player interfaces |
| style | `glass`, `deepin`, `metro`, `booster`, `paper`, `expressive` | distinct modern styles |
| retro | `aqua`, `aero`, `experience`, `chunky-90s` | nostalgic desktop eras |
| artwork | `artwork` | glass over application artwork |
| expressive | `black-edition`, `australian-toddler` | deliberately loud or playful |
| seasonal | `stadium`, `pride`, `winter` | unmistakably seasonal; offer them for their season, not as an everyday default |

### Theme variants

Users choose three independent things, in this order: **theme**, **variant**, and
**color scheme** (light, dark, or automatic). A variant never replaces the color
scheme: every variant must work in light and in dark. Variants are further looks
of one theme, such as color seeds or style generations. The manifest lists them as `variants` (`id`,
`name`); the first is the default. A variant is selected with
`data-pwf-theme-variant` on the root element, and its rules live in the same
stylesheet under `[data-pwf-theme="x"][data-pwf-theme-variant="y"]`. Each color a variant changes is
written as `light-dark(light, dark)`. `createThemeManager().apply(id,
{ variant })` sets the attribute, and `getThemeVariant(manifest, requested)`
resolves unknown or stored values to a valid one.

| Theme | Variants (first is the default) |
| --- | --- |
| `booster` | `modern`, `flat`, `classic` |
| `paper` | `indigo`, `teal`, `deep-orange`, `pink` |
| `expressive` | `violet`, `ocean`, `leaf`, `sunset` |
| `experience` | `blue`, `olive`, `silver` |
| `chunky-90s` | `standard`, `spruce`, `rose`, `brick` |
| `metro` | `cobalt`, `teal`, `violet`, `orange` |
| `pangom` | `red`, `blue`, `green`, `lime` |

A variant's `name` is English; `names` holds further languages, German at
least.

## Theme picker

Applications do not repeat the list of themes. The build writes
`theme-catalog.js` from the manifests, and `createThemePicker()` offers every
theme with its variants:

```html
<label class="pwf-field"><span class="pwf-label">Theme</span>
  <select class="pwf-select" data-pwf-theme-select></select></label>
<label class="pwf-field"><span class="pwf-label">Variation</span>
  <select class="pwf-select" data-pwf-theme-variant-select></select></label>
```

```js
import { createThemeManager, createThemePicker } from './dist/pwf.js';
import { themeCatalog } from './dist/theme-catalog.js';

const manager = createThemeManager();
themeCatalog().forEach((theme) => manager.register(theme));
createThemePicker(document, { manager, storage: localStorage });
```

An application that ships only some themes registers only those. The picker
groups themes by category, names variants in the page language, and remembers
the variant of each theme. Without `storage` nothing is stored; with it, the
choice is kept under `pwf.theme`, so pages of one origin that use that key share
it. Write both fields in the order theme, variant, color scheme. Without
JavaScript the page keeps the theme its server rendered.

### Theme features

A theme may offer an optional presentation feature that other themes ignore. Its
manifest lists it in `features`.

| Feature | Theme | Markup | Effect |
| --- | --- | --- | --- |
| `groupbox` | `chunky-90s` | `data-pwf-groupbox="Title"` on a card, panel, or other box | classic group box with the title set into the frame |

Because other themes do not show the title, it must not be the only place for
essential information. When the group needs a name in every theme, add
`role="group"` and an `aria-label` with the same text, or use a visible heading.

`metro` is deliberately animated: tiles turn in, pages slide, windows swivel,
menus unfold, and the loader orbits. All of it is off under reduced motion.
Other themes can reuse the core [motion utilities](components/foundation.md#motion).

PWF never activates a seasonal theme by date. Applications decide when to offer
one and should return users to their previous theme afterwards. Winter's falling
snow stops under reduced motion.

`black-edition` is intentionally overdone. `australian-toddler` uses a soft,
flat, pastel art style drawn entirely with CSS gradients; it contains no
characters, logos, artwork, or names from any television series or other
third-party work, and contributions must keep it that way.

1. Copy one CSS file and its `.theme.json` manifest from `pwf/src/themes`.
2. Choose a lowercase, hyphenated ID and use it in both files.
3. Declare the supported `modes`. For both variants, write each color once as
   `light-dark(light, dark)`: PWF sets `color-scheme` for the automatic, light,
   and dark preference. Set every color token, including the `on-*` text colors,
   and do not set `color-scheme` on the theme root. An element may set
   `color-scheme: dark` to stay dark inside a light variant, as `lite` does for
   its chrome. `light-dark()` requires Chrome or Edge 123, Firefox 120, or Safari
   17.5. **Light and dark are mandatory**: every theme lists both modes. Users choose a
   theme, then a variant, then light, dark, or automatic.
4. Validate the manifest against `pwf/schemas/theme.schema.json`.
5. Load the theme CSS after `pwf.css` and set `data-pwf-theme` on `<html>`.

Applications that offer optional downloads can instead register manifests with
`createThemeManager()`. The manager attaches only the active theme stylesheet,
removes the previous managed stylesheet, and emits `pwf:theme-change`. It does
not store the selection. Use `getThemeModeState(manifest, requestedMode)` before
applying preferences; its `locked` and `resolved` fields prevent unsupported
combinations. Deleting a CSS/manifest pair and its catalog entry is enough to
exclude that design from a distribution.

```html
<link rel="stylesheet" href="/pwf/pwf.css">
<link rel="stylesheet" href="/pwf/themes/standard.css">
<html data-pwf-theme="standard" data-pwf-color-scheme="auto">
```

Themes must preserve visible focus, readable contrast, reduced motion, semantic
markup, and all component states. A theme may be removed from a distribution by
deleting its CSS and manifest and removing the application's reference to it.

The Artwork and Stadium token languages were adapted from the Monitor's local
theme configuration. Its background photographs are not copied into PWF until
their provenance and redistribution licenses can be recorded. Applications may
provide a separately licensed artwork URL through
`--pwf-theme-background-image`.

The player themes are clean PWF reconstructions rather than copies of old
Bootstrap or Bootswatch bundles, fonts, PHP, or image assets. They map colors,
typography stacks, gradients, borders, menus, dialogs, form controls, player
chrome, selection states, and responsive reductions onto the PWF component
vocabulary. Their manifests record the provenance.
The old `custom` handler is not a fixed design; applications reproduce it by
registering their own manifest and token stylesheet through
`createThemeManager()`.

## Pangom

`pangom` is the design of pangom.net: warm paper white in light mode, deep space
in dark mode, a display face for headlines, mono kickers, and buttons shaped like
small planets. In an application the header and footer stay a strip of space in
both modes, divided from the content by the four planet colors. Its variants
(`red`, `blue`, `green`, `lime`) change the accent.

Complete pages outside the app frame use the same theme with the
[Space Stage add-on](space-stage.md). The theme names the fonts Inter, IBM Plex
Mono, and a display face (`Rondalo`, replaceable through `--pwf-font-display`)
but ships none of them; without them system fonts are used.

`pangom-light` is the earlier violet glass design.
