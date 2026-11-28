# Pangom site example

The pangom.net design built with the `pangom` theme and the
[Space Stage add-on](../../docs/space-stage.md). Serve the repository (for example
with `npm run serve`) and open `examples/pangom-site/`.

| File | Content |
| --- | --- |
| `index.html` | interactive view and classic view, menu, message dialog |
| `404.html`, `403.html` | console pages; try `404.html?from=play` |
| `impressum.html`, `datenschutz.html` | placeholders without legal text |
| `site.js`, `site-config.js`, `error-page.js` | application code |
| `strings.js`, `error-strings.js`, `feed.json` | demo content |

URL parameters: `?view=classic`, `?demohour=17` (UTC hour for sun and globe), and
one more that the page does not advertise.

## Real assets

Fonts, imagery, sounds, and original texts are not part of the repository. Put them
into `site-assets/` (ignored by Git) and describe them in
`site-assets/config.json`; see
[Moving an existing site onto the stage](../../docs/space-stage.md#moving-an-existing-site-onto-the-stage).
Without that file the browser reports one failed request for it, which is expected.
