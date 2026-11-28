# Language

`language.js` chooses a visitor's language and can translate a server-rendered
page. `pwf-w/php/language.php` makes the same choice on the server. Neither
stores anything by itself.

## Order of precedence

1. the address, `?hl=en`;
2. the visitor's saved choice;
3. the browser's language list, most wanted first;
4. the fallback, usually `en`.

Each code is matched exactly, then by its base language (`de-AT` finds `de`),
then against a regional offer of that base (`zh` finds `zh-Hans`). The result is
always one of the offered codes.

## In the browser

```html
<label class="pwf-field">
  <span class="pwf-label">Language</span>
  <select class="pwf-select" data-pwf-language disabled>
    <option value="en" lang="en">English</option>
    <option value="de" lang="de">Deutsch</option>
  </select>
</label>
```

```js
import { createTranslator, detectLanguage, initLanguageControls, translateDocument } from '@pangom/pwf';

let storage = null;
try { storage = window.localStorage; } catch { /* Works for this page only. */ }

const { language } = detectLanguage({ available: ['en', 'de'], fallback: 'en', storage });
const t = createTranslator(language === 'de' ? germanTexts : {});

document.documentElement.lang = language;
translateDocument(document.documentElement, t);
initLanguageControls(document, { language, storage });
```

- `detectLanguage()` returns `{ language, source }` and reads only.
  `negotiateLanguage()` is the same decision without browser objects.
- `createTranslator(messages)` uses the source text as key and fills `{name}`
  placeholders. A missing entry shows the source text.
- `translateDocument(root, t, { attributes })` translates text nodes and the
  attributes in `TRANSLATABLE_ATTRIBUTES` once. It leaves `<code>`, `<pre>`,
  scripts, styles, typed text, and everything inside `translate="no"` alone. Run
  it before other scripts write text, and pass `t()` through those scripts.
- `initLanguageControls()` enables each `select[data-pwf-language]`. A choice is
  saved and the page loads again with `?hl=`, so the switch also works without
  storage and leaves no text behind.

Markup that is split by inline elements becomes several keys. Keep sentences in
one text node where word order differs between languages.

Prefer rendering the right language on the server. Translating in the browser
suits static pages: the source language shows briefly, and it is all that
visitors without JavaScript get. Mark content in another language with `lang`.

## On the server

```php
require __DIR__ . '/pwf/integrations/php/language.php';

$language = \Pangom\Pwf\Language::negotiate(
    ['de', 'en'], 'en',
    requested: $_GET['hl'] ?? null,
    saved: $_COOKIE['lang'] ?? null,
    header: $_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? null,
);
header('Vary: Accept-Language');
```

Quality values in `Accept-Language` are respected. The class sets no cookie; that
stays the application's decision. The [PHP shell renderer](shell.md#php-renderer)
takes the result as `lang` and brings its own German and English labels.

## Built-in texts

The launcher and the media player choose German or English wording from the
page's `lang`; `initLaunchers(root, { labels })` and
`initMediaPlayers(root, { labels })` replace it. The Markdown viewer does the same
for its failure message, and `options.messages` replaces it.

## Accessibility and fallback

Set `lang` on the document to the language actually shown, and give each option
of a language list its own `lang`. Write the control `disabled`; it is enabled
only when it can work. Never choose a language from the visitor's location.

## The examples

All examples are available in German and English. Their texts are in
`examples/i18n/`, and tests fail when a demo text lacks a translation.
