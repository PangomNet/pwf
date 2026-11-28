# Add-ons and the first media package

PWF Core stays small even when the complete download contains many features.
An add-on is a removable directory with a manifest, one side-effect-free module,
optional styles, and explicit capabilities. The public manifest contract is
`pwf/schemas/addon.schema.json`; applications decide which packages to register and
which capabilities to grant.

## Registry lifecycle

```js
import { createAddonRegistry } from '@pangom/pwf';
import * as mediaPlayer from '@pangom/pwf/addons/media-player/media-player.js';

const registry = createAddonRegistry({ capabilities: ['media-playback'] });
registry.register(manifest, mediaPlayer);
await registry.activate('media-player', { root: document });
```

Import and registration do not change the page. `activate()` may return a
cleanup function; `deactivate()` calls it before an application removes the
package. Missing dependencies and capabilities fail before activation. Storage,
network access, route ownership, and consent are never granted implicitly.

## Media Player alpha contract

`pwf/addons/media-player` is the first executable add-on. Its baseline is a native
`audio` or `video` element. `initMediaPlayers()` connects optional play, mute,
timeline, queue, metadata, and Media Session controls inside
`[data-pwf-media-player]`. It emits `pwf:media-source-change` when the user
chooses a queued item and returns a cleanup function.

The current slice establishes presentation and lifecycle only. The following
remain planned extensions of the same package rather than Core requirements:

- typed metadata and artwork objects;
- chapter and subtitle selection;
- queue persistence through an injected adapter;
- richer Media Session actions;
- a PanPlay provider adapter;
- streaming/error states and tested audio descriptions.

No demonstration media, codec, player library, analytics, or remote service is
bundled. Applications retain control of media licenses and network policy.

## Distribution and removal

The build copies add-ons to `dist/addons` without merging their CSS or JavaScript
into `dist/pwf.css` or `dist/pwf.js`. Deleting an add-on directory and its app
registration leaves Core and every ordinary route usable.

## Motion Library

`pwf/addons/motion-library` is a removable package with 97 effects. It needs
only the core [motion base class](components/foundation.md#motion): add
`pwf-motion` and one `pwf-fx--<name>` class.

| Family | Effects |
| --- | --- |
| attention | `bounce`, `flash`, `pulse`, `rubber-band`, `shake-x`, `shake-y`, `head-shake`, `swing`, `tada`, `wobble`, `jello`, `heart-beat` |
| back-in | `back-in-down`, `back-in-left`, `back-in-right`, `back-in-up` |
| back-out | `back-out-down`, `back-out-left`, `back-out-right`, `back-out-up` |
| bounce-in | `bounce-in`, `bounce-in-down`, `bounce-in-left`, `bounce-in-right`, `bounce-in-up` |
| bounce-out | `bounce-out`, `bounce-out-down`, `bounce-out-left`, `bounce-out-right`, `bounce-out-up` |
| fade-in | `fade-in`, `fade-in-down`, `fade-in-down-big`, `fade-in-left`, `fade-in-left-big`, `fade-in-right`, `fade-in-right-big`, `fade-in-up`, `fade-in-up-big`, `fade-in-top-left`, `fade-in-top-right`, `fade-in-bottom-left`, `fade-in-bottom-right` |
| fade-out | `fade-out`, `fade-out-down`, `fade-out-down-big`, `fade-out-left`, `fade-out-left-big`, `fade-out-right`, `fade-out-right-big`, `fade-out-up`, `fade-out-up-big`, `fade-out-top-left`, `fade-out-top-right`, `fade-out-bottom-left`, `fade-out-bottom-right` |
| flip | `flip`, `flip-in-x`, `flip-out-x`, `flip-in-y`, `flip-out-y` |
| light-speed | `light-speed-in-right`, `light-speed-out-right`, `light-speed-in-left`, `light-speed-out-left` |
| rotate-in | `rotate-in`, `rotate-in-down-left`, `rotate-in-down-right`, `rotate-in-up-left`, `rotate-in-up-right` |
| rotate-out | `rotate-out`, `rotate-out-down-left`, `rotate-out-down-right`, `rotate-out-up-left`, `rotate-out-up-right` |
| special | `hinge`, `jack-in-the-box`, `roll-in`, `roll-out` |
| zoom-in | `zoom-in`, `zoom-in-down`, `zoom-in-left`, `zoom-in-right`, `zoom-in-up` |
| zoom-out | `zoom-out`, `zoom-out-down`, `zoom-out-left`, `zoom-out-right`, `zoom-out-up` |
| slide-in | `slide-in-down`, `slide-in-left`, `slide-in-right`, `slide-in-up` |
| slide-out | `slide-out-down`, `slide-out-left`, `slide-out-right`, `slide-out-up` |

```html
<link rel="stylesheet" href="/pwf/addons/motion-library/motion-library.css">
<div class="pwf-motion pwf-fx--fade-in-up">…</div>
```

```js
import { clearMotion, playMotion } from '/pwf/addons/motion-library/motion-library.js';
await playMotion(element, 'tada');
```

`playMotion()` restarts an effect and resolves when it ends; `clearMotion()`
removes it, and `MOTION_GROUPS` lists every effect with its `exit` flag. Exit
effects keep their final frame, so remove or hide the element deliberately and
keep focus and the accessibility tree in step: an invisible element is still
focusable until it is hidden. Effects are decoration. Reduced motion shortens
them to the final state. Do not loop them without a pause control, and avoid
`flash` on large areas. Wrap effects that leave their box in a container with
`overflow: clip`. Without the stylesheet, content simply appears.

The effect families and names follow the common vocabulary of CSS animation
libraries; the keyframes are PWF's own.

## Space Stage

`pwf/addons/space-stage` builds complete pages outside the application frame:
animated sky and globe, planet menu with panels, classic view, link feed, and
console-style error pages. See [Space Stage](space-stage.md) and the example in
`examples/pangom-site/`.
