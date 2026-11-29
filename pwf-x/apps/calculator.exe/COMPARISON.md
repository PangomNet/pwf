# PWF Calculator and the Windows 10 calculator

A side project with a serious point: **PWF is more than a design framework or a
template for websites and small apps. It can be the base of real everyday
applications**, also native ones without HTML. So we rebuilt a program everyone
knows, the Windows calculator, and put both side by side.

**Our view:** we cannot say that ours is better, but it is remarkably close.
In everyday use most people might hardly notice a difference. That is our
impression; nobody was asked. It can also look like Windows 95, and it needs no
UWP. Where it still falls behind, we have hardly tried yet: it has not been
optimized. We think that explains part of the gap, but we have not investigated
it.

Read the [source](src/lib.rs). It is all there.

## How long it took

Built with *vibe coding*: the maintainer described goals, tried results, and
corrected course; Anthropic's Claude (through Claude Code) wrote the code. See
[how AI is used](../../../docs/ai-assistance.md).

On the night of 28 to 29 November 2026, local time:

| Step | About |
| --- | --- |
| [Web version](../calculator/README.md) with all its modes, and the theme catalog in the core | 00:01 to 00:46, three quarters of an hour |
| Native Rust program, ported from the web version | 00:46 to 01:16, **half an hour** |
| From the first file to the first commit with both | **an hour and a quarter** |

Comparing and fixing took roughly another hour or so. Not everything started from
zero: the PWF design and its themes existed; behavior, keypads, and unit tables
follow [microsoft/calculator](https://github.com/microsoft/calculator) (MIT);
the window comes from the `eframe`/`egui` library.

Both calculators are open source, ours and Microsoft's. One difference: the
graphing engine of the Windows calculator is proprietary, while ours is part of
this repository. Both use what Windows provides.

## How it was compared

- Windows 10 Pro 22H2 (build 19045.7846), Intel Core i9-9900K, 32 GB, NVIDIA
  GeForce RTX 3050, power plan "Balanced". OpenGlass, which changes how Windows
  draws window frames, and a screen recorder were running.
- The calculator of this Windows 10, version 11.2607.0.0. Whether that is the
  newest version was not checked.
- PWF Calculator 0.1.0-alpha.1, release build.
- **One computer.** The AI operated both programs through computer control,
  which types much faster than a person, while the maintainer watched. Not a
  systematic or independent test.

## Start and resources

Warm starts, 10 counted runs each after one warm-up, alternating, with the other
program closed. The clock ran from the launch call until the screen showed the
finished window at its place. The window of the PWF Calculator was moved there
while still hidden. Cold starts were not measured, nor was the delay after a key
press.

| Start, median (fastest to slowest) | Windows | PWF |
| --- | --- | --- |
| First run | 889.5 ms (885–919) | **580.5 ms** (552–601) |
| Second run, later build | 894 ms (871–930) | **582.5 ms** (553–599) |

The PWF Calculator was ready in about 35 % less time.

Memory in the standard mode after a fresh start, from the second run (the first
looked alike), one reading each:

| | Windows | PWF |
| --- | --- | --- |
| Private working set | **27.4 MB** | 44.0 MB |
| Private bytes | **68.0 MB** | 76.2 MB |
| Working set | 91.4 MB | **70.5 MB** |
| Processor time while idle, 15 s | 0 ms | 0 ms |

**It does not use less memory across the board.** By private memory, Windows is
ahead. The shared `ApplicationFrameHost` process that holds the Windows
calculator's window is not counted.

Size: one file of 6.0 MB, which needs the Visual C++ runtime
(`vcruntime140.dll`), the C runtime of Windows, and OpenGL. The Windows
calculator's package folder holds 19.1 MB, plus framework packages it shares
with other apps. That our program needs the Visual C++ runtime is because we were
a bit lazy; [what it needs from Microsoft and how that could be
avoided](README.md#why-microsofts-tools-and-runtime-are-needed).

The changes made after these runs, to the keyboard and the contrast mode, were
not measured again.

## Five reported failures

We chose these five because they were reported for the Windows calculator. We did
not search our own program for failures in the same way. Two of the five need
functions that our program **lacked until shortly before the test**: pasting
whole calculations (case 4) and Alt+1 to Alt+5 (case 2).

| Case | Windows 11.2607 | PWF |
| --- | --- | --- |
| 1. `900+(25)2=` | **50**; with `×` typed before the 2, 950 | 950 |
| 2. Type 123, copy, Alt+3, Alt+2 (pressed one after the other), paste, type | **keyboard stays dead**, the mouse works | works |
| 3. `(5+15)-(10*(5-3))` | no failure: 20, then 0 | the same |
| 4. Paste `80×40` or `80÷40` | **"Invalid input"** (a single number pastes) | 3200 and 2 after `=` |
| 5. Switch the mode and type `5+3=` at once | **input lost in 4 of 5 attempts** | correct 5 of 5 times |

Four of the five appeared. In a later demonstration, the Windows calculator once
more took no keyboard input after a visit to the graphing mode, this time reached
through the menu.

## Failures of ours that the comparison found

Ours is not free of faults. Both are fixed:

- In the standard mode, Windows files `2+3×4` as two calculations in the
  history; we filed one.
- In the native program, Alt and a digit switched the mode **and typed the
  digit**. We added that fault ourselves, together with the shortcuts, and our
  test missed it because it sent only the key, not the character that comes with
  it. The test now sends both, and the maintainer tried the fix on a real window.

Smaller differences remain: our calculation line groups thousands, and dividing
by zero shows other words and disables other keys.

## Side by side

One example each gave the same result in both: sin 30° = 0.5; the parabola
`y = x² − 4`; 255 = `FF` hexadecimal, `377` octal, `1111 1111` binary;
1 to 29 November 2026 = 4 weeks, 28 days; 100 inches = 254 cm.

**Only the Windows calculator**

- currency conversion;
- "keep on top";
- use with a screen reader (not demonstrated; ours cannot, because AccessKit is
  not enabled yet);
- in graphing: tracing and sharing, inequalities, and more analysis;
- more additional results in the converters.

**Only the PWF Calculator, compared with that Windows calculator**

- 26 themes with variants, light or dark; Windows offers light, dark, or as the
  system. In the native program, **6 of the 26 also have their shapes**
  (PWF Standard, Quiet, High Contrast, Chunky 90s, Experience, Metro); the other
  20 take only their colors, without their effects.
- **The Windows 95 look** (Chunky 90s), switched while running;
- German or English, switched inside the program;
- pasting whole calculations;
- one program file: no UWP, no store package.

The Windows 95 look is a look. The program was built and tried on Windows 10 only.

The native program follows the light or dark setting of Windows. At the time of
the comparison it did **not** follow the high-contrast mode of Windows. We had
simply forgotten it, and it was a small addition: while the mode is on, the
program now shows its High Contrast theme, light or dark like the Windows window
color. It uses the colors of that theme, not the contrast colors chosen in
Windows. Tests answer the question in place of Windows; **the mode itself has not
been switched on to try it.** We did not test the Windows calculator in that
mode either.

## Linux and macOS

**Nothing has been built or tried on either.** We expect a desktop port to take
little work, which is an estimate:

- The calculation core contains no platform code.
- Platform differences sit in [one file](src/ui/platform.rs) of about 100 lines,
  out of roughly 8,400 lines of Rust, plus one line in `main.rs`.
- **Linux:** enable the `x11` and `wayland` features of `eframe` in
  `Cargo.toml`. They are off now, and without them there is no window. Settings
  folder and language already have a Linux path. Fonts would be the bundled ones,
  so check that every sign is there.
- **macOS:** move the settings to the folder macOS expects, ask the system for
  the language, check the keyboard shortcuts, and build an app bundle.
- Both need their extra libraries downloaded, packaging, signing where required,
  and a real test. It will not look pixel for pixel the same.

Android is more work: packaging and a layout for touch.
