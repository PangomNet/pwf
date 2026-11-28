# Rich form fields

Selects, dates, numbers, file uploads, and validation messages that look and work
like part of the application. Working example: `examples/forms/`.

## The one rule

The native control stays in the document. It holds the value, is submitted with
the form, fires `input` and `change`, and follows `required`, `disabled`, `min`,
`max`, and form reset. The enhanced field is only its face. Without JavaScript,
or if a script fails, the ordinary control is there.

```js
import { initForms } from '@pangom/pwf';

const forms = initForms(document);   // only marked fields are touched
forms.destroy();                      // restores the native controls
```

`initShell()` calls it for you. Enhance fields added later by calling
`initForms()` on their container; a field is never enhanced twice.

## Combobox

```html
<label class="pwf-field">
  <span class="pwf-label">Destination</span>
  <select class="pwf-select" name="destination" data-pwf-combobox required>
    <option value="">Search …</option>
    <optgroup label="Coast">
      <option value="harbor" data-pwf-description="Ferries">Harbor town</option>
    </optgroup>
  </select>
</label>
```

| Markup | Effect |
| --- | --- |
| `multiple` | several values, shown as removable chips |
| `data-pwf-create` | visitors may add own entries; a comma also adds one in multiple fields |
| `data-pwf-search="off"` | a styled select without filtering; typing jumps to an entry |
| `data-pwf-placeholder` | placeholder text; a first option with an empty value serves too |
| `data-pwf-description`, `data-pwf-keywords` | second line, and extra words the search finds |
| `data-pwf-color` | a color dot in the list and a tinted chip; never the only carrier of meaning |
| `<optgroup>`, `disabled` | groups and unavailable entries |

Search ignores case and accents.

**Loading from a server:** pass `load` for that field. It receives the typed
text and an `AbortSignal` and returns `{ value, label, description? }` items;
chosen values stay in the list.

```js
initForms(document, {
  configure: (element) => element.name === 'stop'
    ? { load: (query, { signal }) => fetch(`/stops?q=${encodeURIComponent(query)}`, { signal }).then((r) => r.json()) }
    : undefined
});
```

Own entries and loaded values are ordinary text from the visitor or your server.
Validate them on the server like any other input.

**Keyboard:** Down and Up open the list and move, Page keys move further, Enter
chooses, Escape closes only the list, Backspace in an empty multiple field removes
the last chip. The pattern is the WAI-ARIA combobox with a listbox.

## Date field

```html
<input class="pwf-input" type="date" name="arrival" data-pwf-date min="2026-01-01">
```

Visitors type a date in the order of the page language (or ISO), or use the
calendar. The submitted value is always `YYYY-MM-DD`. `data-pwf-locale="en-GB"`
sets the locale; US English weeks start on Sunday, others on Monday
(`firstDay` overrides). An unreadable or out-of-range entry blocks submission and
keeps the typed text for correction.

**Keyboard** in the calendar: arrows move by day and week, Home and End to the
ends of the week, Page Up and Down by month, with Shift by year; Enter chooses,
Escape closes. Alt+Down in the text field opens it. Time fields stay native.

## Number field

```html
<input class="pwf-input" type="number" name="people" data-pwf-number min="1" max="8">
```

Adds large minus and plus buttons that respect `min`, `max`, and `step`. The
input stays visible and typeable.

## File drop

```html
<input class="pwf-file" type="file" name="files" multiple accept="image/*,.pdf"
       data-pwf-file-drop data-pwf-max-size="2MB">
```

Choose or drop files, see their sizes, and remove single ones. `accept` and
`data-pwf-max-size` are checked for both ways. **These checks are a convenience,
not protection: the server must check every upload again.** Upload progress and
sending files are the application's job.

## Validation

```html
<form data-pwf-validate> … </form>
```

Uses the browser's constraint validation and shows it in the page: a message at
each field, `aria-invalid` and `aria-describedby`, and a focused summary with a
link to each problem. Messages appear on submission and disappear as soon as a
field is right. `data-pwf-error="…"` replaces the text of one field; for
`pattern`, the `title` attribute is used. An invalid submission does not reach
your own submit handlers on the form. Buttons with `formnovalidate` skip it. The
server must still validate everything.

## Wording

Built-in texts are German or English, chosen by the page's `lang`. Each factory
(`createCombobox`, `createDateField`, `createNumberField`, `createFileDrop`,
`createValidation`) accepts `labels` to replace them.

## Browser features

Popups use the popover API where available, so dialogs and scrolling boxes do not
cut them off; without it they are positioned in place. Positions are calculated
in script. Styleable native selects are not used, since not all widely used
browsers support them yet.

## Accessibility status

The fields follow the WAI-ARIA patterns and are named by their labels. They have
**not yet been tested with screen readers**. Keep a native control (no `data-pwf-`
attribute) wherever that matters more than the looks, for example on phones
where the system picker may be better.
