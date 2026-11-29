# PWF Calculator, native

The [PWF Calculator](../calculator/README.md) built a second time: a program
written in Rust that draws the PWF design itself. There is **no HTML, no web
view, and no browser** behind it. The window, input, and drawing come from the
`eframe`/`egui` library and OpenGL.

Not a Microsoft product. Behavior, keypads, and unit tables follow
[microsoft/calculator](https://github.com/microsoft/calculator) (MIT License,
Copyright (c) Microsoft Corporation, see the
[notices](../../../THIRD_PARTY_NOTICES.md)).

## Build and run

Needs Rust and, on Windows, the Microsoft C++ build tools.

```text
cd pwf-x/apps/calculator.exe
cargo build --release
```

The program is then `target/release/PWF-Calculator.exe`. Built programs are not
part of the repository.

Options for demonstrations: `--mode scientific`, `--theme chunky-90s`,
`--variant brick`, `--scheme light`, `--lang en`, `--size 760x620`,
`--keys "digit:6 multiply digit:7 equals"`, `--portable` (reads and writes no
settings), and `--snapshot picture.png`, which draws the window into a picture
and closes it.

## The same results as the web version

The calculation core is a port of the web version. `tools/generate.mjs` lets the
web version work through long lists of cases and writes down its results;
`tests/parity.rs` requires the Rust core to reach the same:

| Cases | What is compared |
| --- | --- |
| 3708 key sequences, 126,831 key presses | after **every** press: display, calculation line, memory, history, open parentheses; standard, scientific, programmer |
| 3121 conversions | every unit into every other, with the extra results |
| 9086 | date differences, adding and subtracting dates, pasted numbers and calculations |
| 48 equations | accepted or refused, and values at ten points (floating point, within 1e-12) |

Writing these cases found one crash in the web version, which is fixed in both.

**This shows that the native and the web version agree. It does not show that
either agrees with the Windows calculator.** Only a few calculations have been
compared with it by hand; that is no systematic comparison.

## What works

All modes of the web version: standard, scientific, programmer with bit keypad,
graphing, date calculation, and the twelve converters; history and memory;
keyboard and clipboard; German and English; all 26 PWF themes with their
variants, light, dark, or as the system.

While the high-contrast mode of Windows is on, the program shows the High
Contrast theme, light or dark like the Windows window color; the chosen theme
returns afterwards. It uses the theme's colors, not those chosen in Windows. The
mode is read whenever the window is drawn. This has been tested with answers
given by the tests, not by switching the mode in Windows.

## What does not work yet, and why

| Missing | Why |
| --- | --- |
| Currency conversion | The original's exchange rates are not licensed for others, and there is no data source of our own. The native program also opens no connection. |
| The shapes and effects of 20 themes | The web themes are CSS; a native program cannot use it. Colors of **all** themes are taken over automatically. Shapes are translated by hand for PWF Standard, Quiet, High Contrast, Chunky 90s, Experience, and Metro. The settings say which is which. |
| Theme animations, blur, background pictures | Not translated. |
| Screen readers | The accessibility library (AccessKit) is not enabled yet: one of its packages was not available when this was built, and adding it needs a download. Until then the program **cannot be used with a screen reader**; the web version is the one to use. |
| Graphing: inequalities, more analysis | Our own engine; the original's is proprietary and not published. It computes with floating-point numbers and can miss very close special points. |
| Always on top, several windows, settings of the original | Not built. |
| Linux, macOS, Android | See below. |

Smaller differences from the web version: "today" in the date calculation is the
day in universal time, dates are typed as day, month, year or picked from a
calendar, and Ctrl+R and Ctrl+L work, because no browser needs them.

## Other platforms

The calculation core is plain Rust without platform code. The window library
supports Linux, macOS, and Android in principle, and what differs between
systems (settings folder, language, fonts) is kept in `src/ui/platform.rs`.
**Only Windows has been built and run.** Android would also need packaging and a
touch layout. Until a platform has been built and tried, the program is portable,
not ported. Fonts differ between systems, so it will not look pixel for pixel
the same.

## What was checked

- `cargo test --release`: the parity cases, the number library, readability of
  every theme and variant in light and dark (text contrast of at least 4.5 on the
  window and on keys), keyboard mapping, and the window without a screen: typed
  keys, mouse clicks, menus, and the layout of every mode at 320 × 480 and
  1200 × 800.
- Pictures of the main views, taken with `--snapshot`, were looked at.
- An idle window used no processor time during a five-second check.

- In [the comparison](COMPARISON.md), the AI operated the window through computer
  control.

Not checked: a longer use by hand, high-DPI settings other than that of the
development computer, other Windows versions, and other computers.

## Speed and resources

On one computer, this program was ready sooner after a warm start than the
Windows 10 calculator, and used more private memory. Numbers, conditions, five
test cases, and what is missing: [the comparison](COMPARISON.md).

## Parts

| Path | Content |
| --- | --- |
| `src/bigint.rs` | whole numbers of any size, written for this program |
| `src/rational.rs`, `src/functions.rs` | exact fractions and the scientific functions |
| `src/standard.rs`, `src/scientific.rs`, `src/programmer.rs` | the calculators |
| `src/converter.rs`, `src/dates.rs`, `src/graph.rs` | converters, dates, graphing |
| `src/*_data.rs` | generated: units, texts, theme colors |
| `src/ui/` | the window and the native PWF design |
| `tools/generate.mjs` | writes the generated files and the parity cases |
| `tests/` | the parity test and its cases |

Libraries and their licenses: [THIRD_PARTY_CRATES.md](THIRD_PARTY_CRATES.md). A
published program must come with their license texts; no program has been
published.
