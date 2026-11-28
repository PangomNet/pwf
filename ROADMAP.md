# PWF Roadmap

The roadmap is ordered by dependency and migration risk. Each phase should remain
usable on its own; completion does not require removing working ONA code.

## Toward 1.0

First a beta, then the stable release.

Before `1.0.0-beta.1`:

- fix the feature set;
- raise the `pwfVersion` ranges of themes and add-ons, which currently exclude
  versions from 0.2.0 on;
- decide for each catalog entry whether it is stable or stays experimental;
- set the minimum browser versions.

Before `1.0.0`:

- test in Firefox, Safari, and on real phones;
- move at least one real application to the new version;
- pass the [acceptance checks](docs/design-principles.md#acceptance-checks),
  including keyboard and screen reader use;
- publish a PWF website built with PWF.

Ideas around the website: a blog running a WordPress theme made with PWF, as a
first test of such a theme.

## Phase 0 — Foundation slice (complete)

- Repository contracts, architecture, license inventory, and contributor rules.
- Core tokens, layout modes, preferences, focus and motion behavior.
- Theme schema plus independently loadable reference themes.
- Buttons, panels, forms, dialogs, tabs, tables, loaders, and toasts.
- Dependency-light build, contract tests, component catalog, and example page.
- Documentation map, behavioral guide, component recipes, and enforced catalog
  links.

Exit: a static application can use the foundation without ONA globals or cookies,
and build/test output is reproducible.

## Phase 1 — Application shell (in progress)

- Canonical PWF Standard theme with the Monitor-derived 1600 px stage, 17 px
  scale, Mica header, route tabs, content cards, divider, and footer.
- Initial responsive shell frame, desktop page tabs, mobile page selector,
  breadcrumbs, contextual navigation, route accents, content cards, and footer.
- First complete-page home and settings reference routes.
- Separate settings page and first compact quick-settings overlay.
- Monitor-style search and launcher overlays with ordinary page links.
- First safe Markdown content module and documentation route inside the shell.
- Unified PWF Showcase with live component previews, code recipes, three shell
  widths, immediate search focus, and accessible horizontal scroll rails.
- Expanded component families for status, cards, disclosure, navigation, input
  groups, switches, validation, and a side-by-side theme gallery.
- Functional launcher pin/unpin controls with opt-in storage injection.
- Broad page-pattern library: navbars, Heroes, stats, toolbars, avatars, steps,
  timelines, galleries, loading/empty states, and side sheets.
- Space Stage add-on and a rebuild of the pangom.net design as its example
- Twenty-six removable theme packs and an on-demand theme manager, including
  Monitor-derived Artwork/Stadium tokens, PanPlay Studio, and detailed PWF
  reconstructions of all eleven fixed themes found in the local PanPlay/oOPlay
  candidate.
- Sticky secondary bar, tab groups, contextual tab, framed and full-screen
  dialogs, footer display controls, glass buttons, and showcase cards
  (complete in alpha.7).
- PHP shell renderer, canonical HTML template, and frame check (complete in
  alpha.7).
- App launcher history and accessible drag-and-drop ordering (pin persistence is available).
- Local profile/nickname adapter and reserved multi-user slots.
- Navigation adapter with complete page loads as baseline and optional dynamic
  loading as progressive enhancement.
- Expand the PWF-powered showcase with a generated catalog index, print views,
  deeper search, optional progressive transitions, and hosted presentation/wiki
  routes using the same contracts delivered to applications.
- ONA adapter introduced alongside existing ONA behavior; no source removal yet.

Exit: ONA can opt into the shell behind an integration switch and fall back to
its current implementation.

### Design-language ideas (not scheduled)

- `booster`, `paper`, and `expressive` follow established design languages as
  PWF themes over PWF components, without vendoring those libraries. Their
  component coverage can still grow, for example floating action buttons,
  navigation rails, and snackbars.

## Phase 2 — Platform services

- Modular consent categories and policy UI.
- Manifest, service worker, offline page, update prompt, and cache-version API.
- Local search index with provider adapters.
- Extension manifest schema covering versions, routes, settings, dependencies,
  capabilities, licenses, activation, and cleanup (initial contract complete).
- App Center UI and capability review.

## Phase 3 — Content and media

- RSS, Atom, and JSON Feed normalization.
- Status monitor add-on extracted from application-specific presentation.
- Sandboxed PDF viewer and bounded ZIP/file viewer.
- Shared media API: separate player add-on, native fallback, controls, queue and
  initial Media Session activation are available; typed metadata, chapters,
  subtitles, streaming errors, and the PanPlay provider adapter remain.

## Phase 4 — WordPress distribution

- PWF WordPress theme for presentation.
- Separate companion plugin for application behavior.
- GPL-compatible dependency review, packaging, upgrade path, and WordPress coding
  standard checks.

## Phase 5 — Stable ecosystem release

- Stable public API and semantic-versioning policy.
- Migration guides, authored theme guide, extension examples, typed declarations,
  and machine-readable compatibility data.
- Searchable wiki-style reference, presentation/landing pages, versioned API
  documentation, and runnable examples hosted by the PWF documentation site.
- Cross-browser, assistive-technology, performance, PWA, and security matrices.
- Release archives, checksums, provenance, and complete notices.

## Deferred decisions

These are intentionally reversible until their phase begins: package registry,
minimum browser matrix, Tailwind major-version baseline, search engine choice,
service-worker caching library, and WordPress repository distribution.
