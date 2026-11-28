# Foundation components

All foundation components are experimental in PWF 0.1. Their public classes use
the `pwf-` prefix. Examples below show the minimum meaningful markup; applications
should choose headings and landmarks appropriate to their content.

## Button

Use `.pwf-button` on `<button>` for actions and on `<a>` for navigation. Secondary
and quiet variants change emphasis only. Never attach navigation exclusively to
a button when a normal link can express the destination.

```html
<a class="pwf-button" href="/settings/">Open settings</a>
<button class="pwf-button pwf-button--secondary" type="button">Refresh</button>
```

Disabled buttons use the native `disabled` attribute. Links that are temporarily
unavailable should normally be omitted; `aria-disabled` does not prevent
navigation by itself.

Success, warning, and danger button variants communicate emphasis together with
their visible label. Use `.pwf-button-group` only for closely related actions and
give the group an accessible name.

## Panel

`.pwf-panel` provides the translucent Mica-like surface. The `--solid` variant
removes backdrop filtering. The class does not supply semantics.

```html
<section class="pwf-panel" aria-labelledby="service-title">
  <h2 class="pwf-panel__title" id="service-title">Service status</h2>
  <p>All systems operational.</p>
</section>
```

## Form field

Labels remain explicit and hints or errors are connected with
`aria-describedby`. PWF styles validation state but does not invent validation
messages or submit data.

```html
<label class="pwf-field" for="nickname">
  <span class="pwf-label">Display name</span>
  <input class="pwf-input" id="nickname" aria-describedby="nickname-hint">
  <span class="pwf-hint" id="nickname-hint">Stored only when the application allows it.</span>
</label>
```

`.pwf-input-group` joins a field with text or button add-ons. The visible label
still belongs outside the group. `.pwf-switch` styles a native checkbox with
`role="switch"`; checked, focus, and disabled state remain browser semantics.

`aria-invalid="true"` and `aria-invalid="false"` expose explicit invalid and
valid borders. Always connect `.pwf-error` or `.pwf-valid` text with
`aria-describedby`; color alone is insufficient.

## Status alerts, badges, and progress

Alerts use one of `--info`, `--success`, `--warning`, or `--danger`. Routine
updates normally use `role="status"`; urgent failures may use `role="alert"`.
Every alert retains a visible title and description.

```html
<div class="pwf-alert pwf-alert--warning" role="status">
  <span class="pwf-alert__icon" aria-hidden="true">!</span>
  <div><strong class="pwf-alert__title">Connection unstable</strong>
    <div class="pwf-alert__content">Updates may arrive late.</div></div>
</div>
```

Badges are short supplemental labels, never the only name of a control.
`.pwf-progress` wraps a bar whose width is set through
`--pwf-progress-value`; the wrapper carries the native progressbar ARIA values.

## Card

`.pwf-card` is a flexible container with optional header, body, and footer.
Choose an `article` or `section` for content. When the complete card navigates,
put `.pwf-card--interactive` on one anchor instead of adding click behavior to a
generic container.

```html
<article class="pwf-card" data-pwf-tone="warning">
  <header class="pwf-card__header">Status</header>
  <div class="pwf-card__body"><h2 class="pwf-card__title">Review needed</h2></div>
</article>
```

## Dropdown and accordion

Simple dropdowns and accordions use native `details` and `summary`. Their
content, expanded state, Enter/Space behavior, and focusability therefore remain
available without a script. Use a dropdown for a small contextual group; use an
accordion for explanatory content. Complex application menus require their own
ARIA menu behavior instead of these generic patterns.

```html
<div class="pwf-accordion">
  <details class="pwf-accordion__item">
    <summary>What is loaded?</summary>
    <div class="pwf-accordion__body">Only imported modules.</div>
  </details>
</div>
```

## Glass buttons

`.pwf-button--glass` and `.pwf-button--glass-accent` are pill-shaped,
translucent variants built from the surface, blur, and pill-radius tokens. Add
either class to `.pwf-button`; the accent variant marks the primary action. Do
not combine them with status variants. With increased contrast or reduced
transparency they become solid. Translucency sits on whatever is behind it, so
check text contrast over images and gradients.

```html
<button class="pwf-button pwf-button--glass-accent" type="submit">Confirm</button>
<button class="pwf-button pwf-button--glass" type="button">Cancel</button>
```

## Motion

Add `.pwf-motion` and one effect to animate an element when it appears:
`pwf-motion--fade-in`, `--rise-in`, `--slide-in-start`, `--slide-in-end`,
`--zoom-in`, `--flip-in`, `--pop-in`, `--pulse` (three beats), or `--shake`.
Tune with `--pwf-motion-duration`, `--pwf-motion-delay`, and
`--pwf-motion-easing`. `.pwf-motion-stagger` on a parent delays its children one
after another by `--pwf-motion-step`.

```html
<div class="pwf-card-grid pwf-motion-stagger">
  <article class="pwf-card pwf-motion pwf-motion--rise-in">…</article>
  <article class="pwf-card pwf-motion pwf-motion--rise-in">…</article>
</div>
```

Motion is decoration: never make it the only signal for a change, and do not
loop it. Reduced motion, from the operating system or the PWF preference, removes
durations and delays. Content is complete without the classes and without
JavaScript.

## Tint palette

The 30 [showcase colors](#showcase-card) also color other surfaces. Put
`data-pwf-tint="<color>"` on a `pwf-button`, `pwf-badge`, `pwf-card` (its header)
or `pwf-card__header`, `pwf-dialog` (its title bar), `pwf-overlay`,
`pwf-navbar`, `pwf-app__header`, or `pwf-app__subbar`. Text on the tinted
surface switches to white, or to dark on `silver`, `snow`, and `sand`. A tint
wins over decorative theme rules. It is decoration: do not use a color alone to
carry meaning such as success or danger.

```html
<button class="pwf-button" type="submit" data-pwf-tint="teal">Save</button>
<article class="pwf-card" data-pwf-tint="wine">
  <header class="pwf-card__header">Title bar</header>
  <div class="pwf-card__body">…</div>
</article>
```

A custom tint sets `--pwf-tint-glow` and `--pwf-tint-edge` on the element (and
`--pwf-tint-text` for light colors); check its contrast.

## Showcase card

`.pwf-showcase` is a branded tile with a full-bleed gradient in 30 colors.
Applications decide what a color stands for.

- dark: `--teal`, `--amber`, `--violet`, `--blue`, `--rose`, `--slate`, `--emerald`, `--forest`, `--lime`, `--olive`, `--gold`, `--orange`, `--rust`, `--red`, `--crimson`, `--wine`, `--magenta`, `--plum`, `--indigo`, `--navy`, `--ocean`, `--cyan`, `--copper`, `--coffee`, `--graphite`, `--black` (`--blue` is the default)
- light: `--silver`, `--snow`, `--sand`
- special: `--pride`, soft spectrum glows rather than flag stripes

A custom color sets `--pwf-showcase-glow`, `--pwf-showcase-edge`, and
`--pwf-showcase-base`; `--pwf-showcase-background` replaces the whole gradient.
A card looks the same in light and dark schemes and redefines text, status,
surface, and accent tokens for its content, so glass buttons placed in
`.pwf-showcase__actions` match it. A custom light tile must set dark text tokens
itself. With increased contrast the gradient is removed. Place several cards in
`.pwf-card-grid` and do not also add `.pwf-card`.

Use an `<a>` when the whole tile is one destination. A tile that contains
several links, such as linked tags, must be an `<article>` or `<div>`, because
links cannot be nested. Pick a heading level that fits the page. A logo next to
its name is decorative (`alt=""`), and a status needs visible text.

```html
<div class="pwf-card-grid">
  <a class="pwf-showcase pwf-showcase--teal" href="/product">
    <div class="pwf-showcase__header">
      <img class="pwf-showcase__logo" src="/logo.svg" alt="">
      <div>
        <span class="pwf-showcase__eyebrow">Product</span>
        <h3 class="pwf-showcase__title">Name</h3>
      </div>
      <span class="pwf-badge pwf-badge--success">Active</span>
    </div>
    <p class="pwf-showcase__text">Short description.</p>
  </a>
</div>
```

## Display controls

`.pwf-prefs` is a compact toolbar for color scheme, scale, and contrast, made
for the application footer. `initPreferenceControls(root, { controller })`
binds every `data-pwf-pref` control to one preference controller, so the footer
and a settings dialog or page stay in step. The preference name is
`colorScheme`, `contrast`, `motion`, or `scale`.

| Control | Behavior |
| --- | --- |
| button with `data-pwf-pref-value` | sets that value and reports it through `aria-pressed`; with `data-pwf-pref-off` a second press sets the off value |
| select, radio | uses the control value |
| range | applies the value when released; while dragging, only elements with `data-pwf-pref-output="scale"` show the new percentage |
| checkbox | checked sets `data-pwf-pref-value` (default: contrast `more`, motion `reduce`), unchecked sets `data-pwf-pref-off` (default: contrast `standard`, motion `auto`) |

```html
<div class="pwf-prefs" role="group" aria-label="Display" data-pwf-pref-container hidden>
  <span class="pwf-segmented" role="group" aria-label="Color scheme">
    <button class="pwf-prefs__button" type="button" data-pwf-pref="colorScheme"
      data-pwf-pref-value="auto" aria-label="Automatic">A</button>
    <button class="pwf-prefs__button" type="button" data-pwf-pref="colorScheme"
      data-pwf-pref-value="light" aria-label="Light">L</button>
    <button class="pwf-prefs__button" type="button" data-pwf-pref="colorScheme"
      data-pwf-pref-value="dark" aria-label="Dark">D</button>
  </span>
  <label class="pwf-prefs__scale">
    <span class="pwf-visually-hidden">Scale</span>
    <input class="pwf-range" type="range" min="0.75" max="1.5" step="0.05" data-pwf-pref="scale">
  </label>
  <button class="pwf-prefs__button" type="button" data-pwf-pref="contrast"
    data-pwf-pref-value="more" data-pwf-pref-off="standard" aria-label="Increased contrast">C</button>
</div>
```

```js
import { createPreferenceController, initPreferenceControls } from './pwf/pwf.js';

let storage = null;
try { storage = window.localStorage; } catch { /* Keep preferences in memory. */ }
const controller = createPreferenceController({ storage, storageKey: 'my-app.preferences' });
controller.apply();
const controls = initPreferenceControls(document, { controller });
```

The toolbar uses pressed buttons inside `role="group"`. Do not label it a
`radiogroup`, which would require radio roles and arrow-key behavior. Give each
icon-only button an accessible name. Without JavaScript the controls cannot
work, so the `hidden` container stays hidden; the page follows the operating
system as long as the server markup uses `auto`.

Each change dispatches `pwf:preference-change` with `key` and `preferences`.
Call `controls.sync()` after changing preferences in code. Disabling controls,
for example for a theme with one fixed color scheme, remains the application's
task. Stored preferences take effect when the module script runs, so a page may
first appear with its server-rendered settings.

## List group and pagination

List groups arrange related links, buttons, or static rows. Use
`aria-current="page"` on the current link. Pagination uses a list inside a named
`nav`; disabled entries are non-link elements with `aria-disabled="true"`.

## Dialog

Use a native named `<dialog>`. The opener references its ID. `initDialogs()` adds
opening, closing, initial focus, and focus return. Dialog content that must be
available without JavaScript also needs an ordinary-page route.

```html
<button class="pwf-button" type="button" data-pwf-dialog-open="help">Help</button>
<dialog class="pwf-dialog" id="help" aria-labelledby="help-title">
  <div class="pwf-dialog__body">
    <h2 id="help-title">Help</h2>
    <p>Dialog content.</p>
  </div>
  <div class="pwf-dialog__footer">
    <button class="pwf-button" type="button" data-pwf-dialog-close>Close</button>
  </div>
</dialog>
```

### Framed dialog

`.pwf-dialog--framed` gives a dialog a title bar with window controls, a content
area that scrolls on its own, and an action area that stays visible.

| Class or attribute | Effect |
| --- | --- |
| `pwf-dialog--responsive` | fills the screen up to 40rem width, a centered window above |
| `pwf-dialog--fullscreen` | always fills the screen |
| `pwf-dialog--compact` | narrow window for short questions; stays centered on phones |
| `data-pwf-dialog-maximize` on a button | toggles full screen; the button reports `aria-pressed` and the dialog gets `data-pwf-maximized` |
| `pwf-dialog__footer-start` | keeps a secondary action at the start of the action area |

Put `pwf-dialog__header`, `pwf-dialog__body`, and `pwf-dialog__footer` directly in
the dialog, or inside one `form.pwf-dialog__frame` so that footer buttons submit
the fields.

```html
<button class="pwf-button" type="button" data-pwf-dialog-open="edit">Edit</button>
<dialog class="pwf-dialog pwf-dialog--framed pwf-dialog--responsive" id="edit"
  aria-labelledby="edit-title" data-pwf-confirm-dirty="Discard your changes?">
  <form class="pwf-dialog__frame" method="post" action="/items/7">
    <header class="pwf-dialog__header">
      <h2 class="pwf-dialog__title" id="edit-title">Edit item</h2>
      <div class="pwf-dialog__controls">
        <button class="pwf-dialog__control" type="button" data-pwf-dialog-maximize
          aria-pressed="false" aria-label="Maximize">□</button>
        <button class="pwf-dialog__control" type="button" data-pwf-dialog-close
          aria-label="Close">×</button>
      </div>
    </header>
    <div class="pwf-dialog__body">
      <label class="pwf-field"><span class="pwf-label">Name</span>
        <input class="pwf-input" name="name"></label>
    </div>
    <footer class="pwf-dialog__footer">
      <button class="pwf-button pwf-button--secondary" type="button" data-pwf-dialog-close>Cancel</button>
      <button class="pwf-button" type="submit">Save</button>
    </footer>
  </form>
</dialog>
```

Name the dialog with `aria-labelledby` pointing at the title, and give icon-only
controls an accessible name. The maximize button keeps one name and changes only
its pressed state. The maximize control is hidden where the dialog already fills
the screen. For a question that must be answered, add `role="alertdialog"` and
`aria-describedby`.

On opening, focus goes to `autofocus` or `data-pwf-dialog-focus`, otherwise to the
first control in the content, otherwise to a dismissing button in the action
area. Title bar controls and destructive actions are therefore not focused first.

Without JavaScript the trigger does nothing, so anything essential needs an
ordinary page with the same form. Use `.pwf-overlay` for transient tools such as
search, launcher, and quick settings, and `.pwf-sheet` for side panels.

### Closing and unsaved input

Add `data-pwf-dialog-backdrop-close` to close on a backdrop click. The click
counts only when the pointer also went down on the backdrop, so selecting text
and releasing outside keeps the dialog open.

Add `data-pwf-confirm-dirty` to a dialog whose input is lost on closing. While a
form control differs from its initial markup value, a backdrop click, a
`data-pwf-dialog-close` control, and Escape ask first. The attribute value is the
question; without one PWF asks "There are unsaved changes. Close anyway?". Set it
in the page language.

```html
<dialog class="pwf-dialog" id="edit" aria-labelledby="edit-title"
  data-pwf-dialog-backdrop-close data-pwf-confirm-dirty="Discard your changes?">…</dialog>
```

`initDialogs(root, { confirmDiscard })` replaces `window.confirm` with another
synchronous answer, and `hasUnsavedChanges(dialog)` exposes the same check. The
guard does not cover form submission, `closeDialog()` calls, or leaving the page.
Closing does not reset the controls. Browsers may still force a modal dialog
closed on a repeated close request, so treat the question as a convenience, not
as protection against data loss. Do not set the attribute on dialogs that save
every change immediately.

## Tabs

Tabs require stable tab and panel IDs. Before `initTabs()`, leave every panel
visible so the content remains readable. Initialization selects one panel and
adds arrow, Home, and End keyboard behavior.

```html
<section data-pwf-tabs>
  <div class="pwf-tabs__list" role="tablist" aria-label="Views">
    <button class="pwf-tabs__tab" id="summary-tab" role="tab"
      aria-selected="true" aria-controls="summary-panel">Summary</button>
    <button class="pwf-tabs__tab" id="table-tab" role="tab"
      aria-selected="false" aria-controls="table-panel">Table</button>
  </div>
  <div class="pwf-tabs__panel" id="summary-panel" role="tabpanel"
    aria-labelledby="summary-tab">Summary content</div>
  <div class="pwf-tabs__panel" id="table-panel" role="tabpanel"
    aria-labelledby="table-tab">Table content</div>
</section>
```

## Table

The scroll wrapper prevents a wide table from expanding the page. Give the
wrapper an accessible region name when keyboard users may need horizontal
scrolling. Keep captions and scoped header cells in the table.

```html
<div class="pwf-table-scroll" tabindex="0" role="region" aria-label="Departures">
  <table class="pwf-table">
    <caption>Next departures</caption>
    <thead><tr><th scope="col">Time</th><th scope="col">Line</th></tr></thead>
    <tbody><tr><td>13:05</td><td>410</td></tr></tbody>
  </table>
</div>
```

## Loader

The ring is decorative. Put it inside a status with readable text. Reduced-motion
rules stop the animation but leave status text and the visual indicator present.

```html
<div role="status">
  <span class="pwf-loader" aria-hidden="true"></span>
  <span>Loading departures…</span>
</div>
```

## Toast

Call `showToast(message)` after an action needs a short announcement. Content is
inserted as text. Use `tone: 'danger'` only for an urgent failure, and use
`duration: 0` when the message must remain until dismissed.

```js
import { showToast } from '@pangom/pwf';

showToast('Settings saved.');
showToast('Connection failed.', { tone: 'danger', duration: 0 });
```

Toasts should not contain essential instructions or replace inline form errors,
because transient content can be missed.
# Page and content patterns

PWF ships reusable page compositions without assigning application meaning.
`pwf-navbar`, `pwf-nav`, `pwf-hero`, `pwf-stats`, `pwf-toolbar`, avatars, media
objects, steps, timelines, ratios, figures, and `pwf-gallery` all work without
JavaScript. A Hero remains a labelled `section`; every navigation destination
remains an anchor; a gallery remains an ordinary horizontally scrollable list.

```html
<section class="pwf-hero pwf-hero--split" aria-labelledby="welcome-title">
  <div class="pwf-hero__content">
    <h1 class="pwf-hero__title" id="welcome-title">Build an application</h1>
    <div class="pwf-hero__actions"><a class="pwf-button" href="/start">Start</a></div>
  </div>
  <div class="pwf-hero__visual" aria-hidden="true">…</div>
</section>
```

## Loading, empty state, and Side Sheet

Skeletons supplement a labelled region with `aria-busy="true"`; they never
replace its accessible name. Animation stops under reduced motion. Empty states
use a labelled section with an actionable next step. `pwf-sheet` is a native
dialog presentation, activated by the same `data-pwf-dialog-open` contract as a
modal. Important sheet content must also have a complete-page route.

## Extended form recipes

`pwf-floating`, `pwf-file`, `pwf-range`, datalists, and the twelve-column
`pwf-form-grid` extend the same native controls. Visible labels remain present;
file restrictions and server errors must be written as text rather than encoded
only in accept patterns or color.
