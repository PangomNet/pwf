# pwf-x — executables

**Early start.** The first application is the PWF Calculator, built twice: as an
[installable web app](apps/calculator/README.md) and as a
[native Windows program in Rust](apps/calculator.exe/README.md) without HTML.
There are no Android programs, and no program has been published.

pwf-x is the place for real desktop and Android applications that use the same
interface concept as the web: the shell, windows with minimize, maximize, and
close, themes, and components from [the core](../pwf/README.md). A cross-platform
foundation, possibly in Rust, is an idea that has not been decided.

## There is no single way

PWF is a design system that people use as they need it. Which technology carries
an application is decided for each application, by whoever builds it:

- **HTML inside a window.** The application is written for the web, and a layer
  such as Electron or a system web view puts it into a window of its own. This
  is a full, legitimate way.
- **Native, without HTML.** For an application that must not run a web view in
  the background, the PWF design is translated into what the native platform
  needs: its colors, shapes, spacing, and behavior, drawn by native code.

Neither is the required one. A native translation has to keep the design
recognizable and to state what it does not carry over.

### The calculator both ways

The [web version](apps/calculator/README.md) and the
[native version](apps/calculator.exe/README.md) share one design: the native one
takes the colors of the core themes automatically and redraws chosen shapes by
hand. A test holds both calculation cores to the same results. The native one
was [compared with the Windows 10 calculator](apps/calculator.exe/COMPARISON.md)
on one computer.

## Boundary

pwf-x may use the core's public contracts. It does not depend on
[pwf-w](../pwf-w/README.md) unless an application explicitly needs a server, and
the core never depends on it.

## Version and releases

The version is in `manifest.json`, together with the range of core versions it
works with. A change that only concerns it, for
example after an update of its platform foundation, releases only pwf-x,
with the tag `pwf-x-v<version>` and its binaries.
