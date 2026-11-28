# pwf-w — the web and server layer

Brings [the core](../pwf/README.md) onto servers and into web hosts. **A server
language is optional:** static HTML with the core files is the baseline.

| Folder | Content |
| --- | --- |
| `php/shell.php` | renders the application frame in PHP 8.0 or newer |
| `php/wordpress-feed.php` | named adapter: WordPress posts as a same-origin JSON feed |
| `php/config.php` | [configuration](../docs/configuration.md#on-the-server) from JSON, INI, or XML |
| `php/language.php` | [language choice](../docs/components/language.md#on-the-server) from address, saved choice, and browser |

The build copies `php/` to `dist/integrations/php/`, the path applications
already use. Documentation: [PHP renderer](../docs/components/shell.md#php-renderer)
and [Link feed](../docs/space-stage.md#link-feed).

## Ideas, not scheduled

A server core of its own (for example in Rust) that delivers HTML, JSON, and
WebSockets, with PHP staying a thin adapter for classic web hosting; a WordPress
theme with a companion plugin.

## Boundary

pwf-w may use the core's public contracts. It must not change how the core
behaves, and the core never depends on it.

## Version and releases

The version is in `manifest.json`, together with the range of core versions it
supports. A change that only concerns this layer releases only this layer, with
the tag `pwf-w-v<version>`.
