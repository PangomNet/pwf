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
| core and brand | `standard`, `quiet`, `pangom`, `panplay-studio`, `artwork` | everyday designs |
| player | `the-player`, `lite`, `loud`, `high-contrast`, `glass`, `deepin`, `aqua`, `aero`, `experience`, `chunky-90s`, `metro` | rebuilt from the media player's designs; see [Player themes](player-themes.md) |
| expressive | `black-edition`, `australian-toddler` | deliberately loud or playful |
| seasonal | `stadium`, `pride`, `winter` | unmistakably seasonal; offer them for their season, not as an everyday default |

PWF never activates a seasonal theme by date. Applications decide when to offer
one and should return users to their previous theme afterwards. Winter's falling
snow stops under reduced motion.

`black-edition` is intentionally overdone. `australian-toddler` uses a soft,
flat, pastel art style drawn entirely with CSS gradients; it contains no
characters, logos, artwork, or names from any television series or other
third-party work, and contributions must keep it that way.

1. Copy one CSS file and its `.theme.json` manifest from `src/themes`.
2. Choose a lowercase, hyphenated ID and use it in both files.
3. Declare the supported `modes`. For both variants, write each color once as
   `light-dark(light, dark)`: PWF sets `color-scheme` for the automatic, light,
   and dark preference. Set every color token, including the `on-*` text colors,
   and do not set `color-scheme` on the theme root. An element may set
   `color-scheme: dark` to stay dark inside a light variant, as `lite` does for
   its chrome. `light-dark()` requires Chrome or Edge 123, Firefox 120, or Safari
   17.5. A theme with a single appearance lists exactly one mode.
4. Validate the manifest against `schemas/theme.schema.json`.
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
