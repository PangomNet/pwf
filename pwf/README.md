# pwf — the core

The heart of the Pangom Web Framework: how an interface is built and how it
behaves. It needs no server language and no particular application.

| Folder | Content |
| --- | --- |
| `src/` | design tokens, layout, components, application shell, themes, browser modules |
| `addons/` | optional, removable packages built on the core |
| `schemas/` | machine-readable contracts for themes, add-ons, catalog, and licenses |
| `catalog/` | the index of public components |

The CSS and browser modules belong here because they are the concept in
executable form: they run from static files, without a backend. [pwf-x](../pwf-x/README.md)
is meant to reuse them.

## Boundary

- Nothing in `pwf/` may depend on `pwf-w/` or `pwf-x/`.
- No server code, no host product (a CMS, an application, a store), and no
  product data belong here. Connecting to a host is an adapter's job.

A test checks the parts of this boundary that can be checked mechanically.

## Version and releases

The core version is the one in the root `package.json`. Release tags are
`pwf-v<version>`. The principles it follows are in
[Design principles](../docs/design-principles.md).

Consumers keep using the built files in `dist/`; their layout did not change.
