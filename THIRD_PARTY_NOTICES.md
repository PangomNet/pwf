# Third-party notices

The foundation source currently contains no vendored third-party code, fonts,
icons, images, or compiled Tailwind output.

PWF is designed to integrate with **Tailwind CSS**, which is available under the
MIT License. Tailwind is an optional build-time dependency supplied by the
adopting project; its code is not included in this repository's foundation
bundle. Distributions that include Tailwind output or packages must retain the
applicable Tailwind license notice.

The ONA Monitor is used only as a migration reference. This repository does not
copy its Rondalo font, Font Awesome assets, PDF.js files, Leaflet files, regional
datasets, branding, or other vendor assets. Any later migration of an asset must
first add its origin, version, license, notice obligations, and distribution
status to `licenses/inventory.json`.

The planned WordPress theme and companion plugin will be reviewed and distributed
as separate GPL-compatible outputs. Their notices will not be inferred from the
MIT-licensed core.

## Windows Calculator

The PWF Calculator in `pwf-x/apps/calculator/` rebuilds the behavior and keypad
layouts of [microsoft/calculator](https://github.com/microsoft/calculator)
(revision `79e1ac53`) in its own JavaScript. Taken over as data are the unit
tables: units, their order and preselection, conversion factors, and their German
and English names (`js/units-data.js`). The scientific, programmer, date, and
converter logic follows its code closely. No source files, artwork, or fonts of
that project are distributed, and nothing of its graphing or currency features is
used. Its notice:

```text
Copyright (c) Microsoft Corporation. All rights reserved.

MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED *AS IS*, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
