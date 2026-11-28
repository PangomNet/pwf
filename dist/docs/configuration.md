# Configuration and settings

A PWF instance can be tuned with one configuration file, a small registry of how
the interface behaves. The operator also decides which of these choices visitors
may change. Working example: `examples/settings/`.

## One file, three formats

Choose the format that suits you and name that one file in your application:
`pwf.conf.json`, `pwf.conf.ini`, or `pwf.conf.xml`. All three mean the same.
PWF does not search for files.

| Format | Good at | Watch out for |
| --- | --- | --- |
| JSON | schema validation and completion in editors (`schemas/config.schema.json`) | no comments |
| INI | easy to edit by hand, allows comments | lists are comma separated text |
| XML | comments, familiar in many server and enterprise environments | more to type; no document type declarations |

> The browser loads this file, so **it is public**. Never put passwords, keys, or
> internal paths into it.

```ini
[appearance]
theme = pangom
colorScheme = auto

[shell]
stickySubbar = false

[user]
allow = "appearance.colorScheme, appearance.scale"
```

In XML the root element is `<pwf-config>`, sections are its children, and each
allowed setting is its own `<allow>` element. In INI, comments start a line with
`;` or `#`.

## Settings

| Key | Values | Default | Visitors may get it |
| --- | --- | --- | --- |
| `appearance.theme` | theme ID | `standard` | yes |
| `appearance.themeVariant` | variant ID or empty | empty | yes |
| `appearance.colorScheme` | `auto`, `light`, `dark` | `auto` | yes |
| `appearance.contrast` | `auto`, `more` | `auto` | yes |
| `appearance.motion` | `auto`, `reduce` | `auto` | yes |
| `appearance.scale` | `0.75` to `1.5` | `1` | yes |
| `appearance.layout` | `normal`, `wide`, `fluid` | `normal` | yes |
| `shell.stickyHeader` | `true`, `false` | `true` | no |
| `shell.stickySubbar` | `true`, `false` | `true` | no |
| `shell.divider` | `true`, `false` | `true` | no |
| `progress.enabled` | `true`, `false` | `true` | yes |
| `preloader.enabled` | `true`, `false` | `true` | no |
| `preloader.delay` | 0 to 5000 ms | `150` | no |
| `preloader.minimum` | 0 to 5000 ms | `0` | no |
| `preloader.maximum` | 1000 to 30000 ms | `8000` | no |
| `language.available` | list of codes | `en, de` | no |
| `language.fallback` | code | `en` | no |

`applySettings()` puts the appearance, shell, and progress settings into effect.
The application passes the `preloader.*` values to `initPreloader()` and the
`language.*` values to `detectLanguage()`; visitors choose a language with the
[language control](components/language.md).

**An operator cannot override a visitor's accessibility wishes.** A
configuration can ask for reduced motion or more contrast, but not force full
motion or standard contrast against the system setting. Visitors can choose
those values themselves.

Unknown keys and invalid values are reported in `problems` and replaced by the
default; they never stop the application. A file that cannot be read results in
all defaults.

## What visitors may change

`[user] allow` lists the settings handed to visitors. Without it they get color
scheme, contrast, motion, and scale. An empty list hands over nothing. Keeping
contrast, motion, and scale available is recommended.

A visitor's saved choice counts only while the setting stays allowed. Choices are
saved only through storage the application injects.

## In the browser

```js
import { applySettings, createSettingsStore, initSettingsPanels, loadConfig } from '@pangom/pwf';

const config = await loadConfig('/pwf.conf.ini');
let storage = null;
try { storage = window.localStorage; } catch { /* Choices last for this page. */ }

const store = createSettingsStore({ config, storage });
const apply = (values) => applySettings(values, { themeBase: '/pwf/themes' });
apply(store.all());
store.subscribe(apply);
await initSettingsPanels(document, { store, themes });
```

`themeBase` is needed to switch theme stylesheets; without it the theme stays as
rendered. `themes` is a list of `{ id, name, variants }`, for example from your
theme manifests; without it no theme field is shown.

## Settings panel

Put the settings into any page, for example your service's own settings page:

```html
<section aria-labelledby="interface-title">
  <h2 id="interface-title">Appearance</h2>
  <div data-pwf-settings></div>
</section>

<!-- Only some of them: names or sections, separated by spaces. -->
<div data-pwf-settings="appearance.colorScheme appearance.scale"></div>
```

The panel's code is a separate module that is loaded only when a page has such a
container. It shows only allowed settings, uses ordinary PWF form components,
keeps several panels in step, and offers a reset to the operator's defaults. Its
wording is German or English by the page language; `labels` replaces it.

**Accessibility and fallback:** every field has a visible label; the slider
applies on release so the page does not move under the pointer. Without
JavaScript the container keeps its content, so put a short explanation there.

## On the server

Reading the configuration on the server makes the first response already right:

```php
require __DIR__ . '/pwf/integrations/php/config.php';

$config = \Pangom\Pwf\Config::load(__DIR__ . '/pwf.conf.xml');
$shell = new \Pangom\Pwf\Shell(\Pangom\Pwf\Config::shellOptions($config) + $options);
```

`shellOptions()` covers theme, variant, color scheme, and layout; the browser
applies the rest with `applySettings()`. PHP 8.0 or newer; XML needs the
SimpleXML extension.
