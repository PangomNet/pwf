# Player themes

Eleven PWF themes began as the fixed designs of the oOPlay/PanPlay media player.
They are now ordinary PWF themes with their own names, sorted into the regular
theme groups rather than a category of their own, and each has a light and a dark
variant. One variant keeps the original composition; the other is a PWF
addition in the same visual language.

| Theme | ID | Former ID | Original variant | Distinctive markers |
| --- | --- | --- | --- | --- |
| The Player | `the-player` | `panplay-default` | dark | translucent charcoal player, teal selection, red and black settings header |
| Lite | `lite` | `panplay-light` | light | light page with deliberately dark header, dialogs, and player; the dark variant is dark throughout |
| Loud | `loud` | `panplay-laut` | dark | condensed type, slate surfaces, teal controls |
| High Contrast | `high-contrast` | `panplay-hc-dark` | dark | pure black or white, structural borders, strong focus outline |
| Glass | `glass` | `panplay-glass` | dark | floating rounded bars, blur, pill controls, coral accent |
| Deepin | `deepin` | `panplay-deepin` | dark | compact radii, translucent panes, cyan gradients, red close hover |
| Aqua | `aqua` | `panplay-aqua` | light | split metallic gradients, striped dialog body, pills, round red close control |
| Aero | `aero` | `panplay-aero` | light | layered glass, split gloss, wide red close control |
| Experience | `experience` | `panplay-winxp` | light | rolling hills, blue title bars, warm dialog face, green player action; dark is a night edition |
| Chunky 90s | `chunky-90s` | `panplay-win9x` | light | 13 px system type, no radii or animation, navy selection, outset and inset borders |
| Metro | `metro` | `panplay-cosmo` | dark | square flat tiles, saturated colors, large light type |

PWF does not ship the player's old Bootstrap bundles, PHP handlers, unlicensed
backgrounds, or font files. Each stylesheet reconstructs the visual rules against
semantic PWF components.

## Required coverage

Every player theme styles the application frame, cards and panels, buttons
including disabled and focus states, form controls, menus, navigation, tabs,
tables, feedback, dialogs and overlays, the media player, and narrow screens.
Warning, success, and danger buttons follow the theme's status tokens instead of
its decorative primary gradient.

## Review procedure

Use `examples/shell/components.html`, switch each tile, and review the full page
in **both** color schemes. Inspect menus and accordions, buttons and status,
forms, navigation, dialogs, tables, feedback, and the media add-on. Then check a
narrow viewport, keyboard focus, increased contrast, and reduced motion.
