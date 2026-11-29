# PWF Calculator

The first application in [pwf-x](../../README.md): a rebuild of the Windows
calculator on PWF. Behavior, keypads, and unit tables follow
[microsoft/calculator](https://github.com/microsoft/calculator) (MIT License,
Copyright (c) Microsoft Corporation, see the
[notices](../../../THIRD_PARTY_NOTICES.md)); the code is written for PWF in
JavaScript. It has its own name and icon; Microsoft's trademarks and artwork
are not used, and the app is not a Microsoft product. It runs in the browser
today. A window of its own as a real program is a later step.

## Run it

The files must come from a web server; opening `index.html` from disk does not
work. In the repository:

```text
npm run serve
```

Then open `/pwf-x/apps/calculator/`. `?hl=de` or `?hl=en` picks the language,
`?theme=metro&variant=teal` a theme and its variant, and `?mode=` a mode:
`standard`, `scientific`, `graphing`, `programmer`, `date`, or a converter such
as `convert-length`.

## What works

- **Standard:** the four operations, percent, reciprocal, square, square root,
  sign, CE, C, and backspace. Operations run in the order they are typed
  (`2 + 3 × 4` is `20`), and `=` repeats the last one. As in the Windows
  calculator, an operator that completes a calculation files it in the history
  (`2 + 3 =` `5`) and the line continues with its result (`5 ×`).
- **Scientific:** operator precedence and parentheses, powers, roots,
  logarithms, factorials (also of fractions), trigonometric and hyperbolic
  functions with their inverses in degrees, radians, or gradians, π, e, random
  numbers, exponent entry and notation, and degree conversion. 32 digits.
- **Programmer:** HEX, DEC, OCT, and BIN side by side, QWORD to BYTE in two's
  complement, bitwise operators, four kinds of shifts, and a bit keypad.
- **Graphing:** up to six equations such as `y = a x^2 + b` or `x = y^2`,
  sliders for variables, moving and zooming with pointer, touch, wheel, or keys,
  reading points off a curve, and zeros, low and high points as text. Angles are
  in radians.
- **Date calculation:** the difference between two dates in years, months,
  weeks, and days, and adding or subtracting years, months, and days.
- **Converters:** volume, length, weight and mass, temperature, energy, area,
  speed, time, power, data, pressure, and angle, with the original's 157 units
  including its comparisons for fun.
- **History and memory** for the standard and scientific mode, and memory for the
  programmer mode, beside the keys in a wide window and as a sheet over them in a
  narrow one. Both are forgotten when the calculator is closed.
- **Keyboard**, including copy and paste of numbers.
- **German and English**, every PWF theme with its variants, light and dark.
- **Installable and offline**, where the browser supports web app manifests and
  service workers.

## What differs from the original

- **Currency conversion is missing.** The original's exchange rates are not
  licensed for others; it needs a data source of its own.
- **The graphing engine is our own.** The original's engine is proprietary and
  not in its published source. Ours computes with floating-point numbers and
  finds special points numerically, so very close ones can be missed. It has no
  inequalities, no tracing by keyboard, and fewer analysis results.
- **Units and their names** come from the original's tables. Pyeong, which the
  original offers only in East Asian regions, is left out. The preselected units
  follow the United States or a metric region, taken from the browser language.
- No settings beyond theme, color scheme, and language; no "always on top" and no
  several windows.
- The behavior was rebuilt from the source. It has **not** been compared side by
  side with the Windows application, and the original's tests are not ported.

## Numbers

Calculations use exact fractions, so `0.1 + 0.2` is `0.3` and `1 ÷ 3 × 3` is
`1`. Square roots that do not come out even are approximated to 50 digits. The
display shows up to 16 significant digits; up to 16 can be typed. Results of
10^10000 and beyond, or as close to zero, are an overflow. The functions of the
scientific mode are computed with 70 places; results that are not exact show 32
digits. The original uses its own arbitrary-precision library, so last digits of
extreme inputs may differ.

## Keys

| Key | Action |
| --- | --- |
| digits, `+` `-` `*` `/`, `,` or `.` | enter a calculation |
| Enter or `=` | equals |
| Escape / Delete / Backspace | C / CE / delete a digit |
| `%`, `r`, `q`, `@` | percent, reciprocal, square, square root |
| F9 | change the sign |
| Ctrl+M, Ctrl+P, Ctrl+Q | store, add to, subtract from memory |
| Ctrl+R, Ctrl+L | recall, clear memory; **only in the installed window**, because a browser tab needs these keys |
| Ctrl+H, Ctrl+Shift+D | show, clear the history |
| Ctrl+C, Ctrl+V | copy, paste a number or a calculation such as `80×40` or `80:40` (also `x`, `•`, `÷`; parentheses in the scientific mode) |
| Alt+1 to Alt+5 | standard, scientific, graphing, programmer, date |

Scientific mode: `s` `o` `t` sine, cosine, tangent (with Shift their inverses),
`(` `)`, `^` or `y` power (`Y` root), `!` factorial, `p` π, `l` log, `n` ln
(`N` e to the x), `x` exponent, `d` or `%` modulo, `v` exponent notation, `|`
absolute value, `#` cube, `[` `]` round down and up, F3 F4 F5 degrees, radians,
gradians.

Enter means "equals", also after a click on a key and while typing. Right after
Tab has moved the focus to a key, Enter presses that key, like any button.
Space always presses the focused key.

Programmer mode: `a` to `f` are digits; `&` `|` `^` `~` and, or, exclusive or,
not; `<` `>` shifts; `%` modulo; F5 to F8 HEX, DEC, OCT, BIN; F12, F2, F3, F4
QWORD, DWORD, WORD, BYTE.

Graphing mode, with the plot focused: arrow keys move, `+` `-` zoom, `0` resets.

## Parts

| File | Content |
| --- | --- |
| `js/rational.js` | exact numbers |
| `js/engine.js` | the standard mode as a state machine, without DOM or language |
| `js/scientific.js` | the scientific mode |
| `js/programmer.js` | the programmer mode |
| `js/dates.js`, `js/date-view.js` | date calculation and its window |
| `js/converter.js`, `js/converter-view.js` | converters and their window |
| `js/units-data.js` | units, names, and factors, generated from the original |
| `js/graph-math.js`, `js/graph-view.js` | the graphing engine and its window |
| `js/functions.js` | roots, logarithms, powers, trigonometry, factorials |
| `js/actions.js` | what each key does |
| `js/format.js` | numbers and expressions in German and English |
| `js/keys.js` | keyboard mapping |
| `js/app.js` | the window, built on the PWF core |
| `js/strings.js` | every text in both languages |
| `sw.js` | offline copy; the network comes first |

`tests/calculator.test.mjs` and `tests/calculator-modes.test.mjs` cover the
numbers, the state machines, dates, conversions, the graphing engine, the
formats, the keyboard mapping, and the offline file list.

## What is stored

The language, the theme with its variants, the mode, and the display preferences, in the browser's local
storage. The display preferences use the core's default key `pwf.preferences`,
so pages on the same origin that use that key share them. The offline copy holds
the application's own files. There are no cookies and no requests to other
servers.

## What was checked

Browser checks ran only in Chromium-based browsers. In Google Chrome the
standard mode also started and calculated with its server switched off, and the
browser reported nothing that stands in the way of installing it; that was
before the other modes were added.

Not checked: screen readers, real phones, Firefox, Safari, an actual
installation as an app, and a side-by-side comparison with the Windows
calculator.
