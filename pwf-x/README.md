# pwf-x — executables

**Not started. There is no code here yet.**

pwf-x is the place for real desktop and Android applications that use the same
interface concept as the web: the shell, windows with minimize, maximize, and
close, themes, and components from [the core](../pwf/README.md). A cross-platform
foundation, possibly in Rust, is an idea that has not been decided.

## Boundary

pwf-x may use the core's public contracts. It does not depend on
[pwf-w](../pwf-w/README.md) unless an application explicitly needs a server, and
the core never depends on it.

## Version and releases

pwf-x gets its own version with its first code. A change that only concerns it,
for example after an update of its platform foundation, releases only pwf-x,
with the tag `pwf-x-v<version>` and its binaries.
