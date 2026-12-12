# Third-party notices · Stanza HR 2.2.0

The [project notice](LICENSE) covers only the author's own material. The inventory below describes the public source tree and its build inputs. It is not a redistribution bundle for compiled applications or container images.

## Files in this repository

The bundled webfonts use the SIL Open Font License 1.1. Keep the following copyright and license texts with their corresponding fonts.

- [IBM Plex Sans](public/fonts/plex-sans-OFL.txt) and [IBM Plex Sans Arabic](public/fonts/plex-arabic-OFL.txt)
- [Inter](public/fonts/inter-OFL.txt)
- [Manrope](public/fonts/manrope-OFL.txt)
- [Noto Sans Arabic](public/fonts/noto-arabic-OFL.txt)

### Topography

[Topography](public/topography.svg) by **Steve Schoger**, from [Hero Patterns](https://heropatterns.com/), is licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The original SVG is unchanged. Stanza uses it as a CSS mask at different scales and colors, including in the [workspace screenshot](docs/images/composer-2.2.0.png). The screenshot shows fictional records. The project license does not restrict reuse of the underlying pattern under CC BY 4.0.

### Identity card

Shady Awad credits [React Bits Lanyard](https://reactbits.dev/components/lanyard?cameraDistance=50) as the source of the model adapted for Stanza. [card.original.glb](src/components/lanyard/card.original.glb) is the rebuild input and [card.glb](src/components/lanyard/card.glb) is the optimized runtime model. The interaction takes inspiration from the component. React Bits is not an installed dependency.

React Bits · Copyright (c) 2026 David Haz · [MIT + Commons Clause License Condition v1.0 and full permission notice](https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md). The published terms distinguish use in an application from redistribution of components themselves. They do not establish a separate license for the underlying model. No independent rights to extract or repackage these files are granted here. Confirm the model's source distribution terms before publishing a standalone source archive.

## Software

[package.json](package.json) lists direct dependencies. The [lockfile](package-lock.json) records exact versions, including development and platform alternatives. The installed package's own license and notices govern. Preserve applicable copyright, permission and warranty notices with copies, including code bundled for browsers.

- React, Vite, Express, Tailwind CSS, BullMQ, Lexical and Three.js use MIT terms. TypeScript and Transformers.js use Apache-2.0. ONNX Runtime uses MIT terms. Check their bundled components separately.
- [Lucide](https://lucide.dev/license) includes Lucide contributors' ISC work and Cole Bemis's Feather material under MIT. Both notices follow below.
- The lockfile omits license fields for four packages. Installed LICENSE files identify MIT terms for busboy 1.6.0 and streamsearch 1.1.0 (Brian White) and webgl-constants 1.1.1 (Tim van Scherpenzeel). [React Three Rapier](https://github.com/pmndrs/react-three-rapier) identifies MIT upstream. Confirm the matching notice for 2.2.0 before binary redistribution.
- Review the selected sharp/libvips native packages for LGPL-3.0-or-later and accompanying terms before shipping an image. Preserve applicable source and relinking rights. Lightning CSS uses MPL-2.0. [caniuse-lite](https://github.com/browserslist/caniuse-lite) uses [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) for compatibility data. Build-time presence alone doesn't establish distribution.
- Check the actual platform and browser bundles for additional notices, including native and WebAssembly payloads. Retain upstream license texts, NOTICE files and any required source access. Separately installed PostgreSQL, extensions, Redis, Nginx and OS packages retain their own version-specific terms.

## Model and maps

The [Dockerfile](Dockerfile) pins four external assets from [Xenova's ONNX conversion](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/tree/2c4055b12046f11709e9df2c122e59ffbdc2f900) of [sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2). The upstream model lists [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0). Weights are outside Git. Before distributing model files or images containing them, confirm the conversion and tokenizer terms, include the license and applicable notices, and identify modifications.

MapLibre GL JS (BSD-3-Clause) renders maps. Hosted tiles and styles are separate from the renderer. MapTiler maps require linked [© MapTiler](https://www.maptiler.com/copyright/) credit and the MapTiler logo on free accounts. Include linked [© OpenStreetMap](https://www.openstreetmap.org/copyright) credit for OSM-based data. Keep credits readable in a map corner. On small screens the [service terms](https://www.maptiler.com/terms/) allow a dedicated one-tap attribution popup. This file does not replace visible map credits.

## Lucide React license

~~~~text
ISC License

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2023 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2025.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The MIT License (MIT) (for portions derived from Feather)

Copyright (c) 2013-2023 Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
~~~~
