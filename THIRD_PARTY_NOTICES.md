# Third-party notices

The tables cover direct dependencies and the transitive packages in `package-lock.json`, including platform-specific optional packages. Original copyright notices, licence texts and attribution files accompany the npm distributions.

## Runtime dependencies

| Package | Locked version | Licence |
| --- | --- | --- |
| `@huggingface/transformers` | 4.3.2 | Apache-2.0 |
| `@mediapipe/tasks-vision` | 1.2.3 | Apache-2.0 |
| `avr8js` | 0.21.1 | MIT |
| `firebase` | 13.4.0 | Apache-2.0 |
| `idb` | 8.0.4 | ISC |
| `next` | 16.4.6 | MIT |
| `qrcode` | 1.5.4 | MIT |
| `react` | 19.3.1 | MIT |
| `react-dom` | 19.3.1 | MIT |
| `react-router-dom` | 7.18.6 | MIT |
| `webgazer` | 3.5.3 | GPL-3.0-or-later |
| `zod` | 4.6.7 | MIT |

## Development dependencies

| Package | Locked version | Licence |
| --- | --- | --- |
| `@eslint/js` | 9.39.5 | MIT |
| `@firebase/rules-unit-testing` | 6.0.0 | Apache-2.0 |
| `@testing-library/dom` | 10.4.2 | MIT |
| `@testing-library/jest-dom` | 6.9.1 | MIT |
| `@testing-library/react` | 16.3.3 | MIT |
| `@testing-library/user-event` | 14.6.13 | MIT |
| `@types/node` | 24.19.2 | MIT |
| `@types/qrcode` | 1.5.6 | MIT |
| `@types/react` | 19.3.0 | MIT |
| `@types/react-dom` | 19.3.0 | MIT |
| `@vitejs/plugin-react` | 5.2.0 | MIT |
| `eslint` | 9.39.5 | MIT |
| `eslint-plugin-jsx-a11y` | 6.10.2 | MIT |
| `eslint-plugin-react-hooks` | 7.1.1 | MIT |
| `fake-indexeddb` | 6.2.8 | Apache-2.0 |
| `firebase-tools` | 15.37.0 | MIT |
| `globals` | 16.5.0 | MIT |
| `jsdom` | 26.1.0 | MIT |
| `prettier` | 3.10.1 | MIT |
| `typescript` | 5.9.3 | Apache-2.0 |
| `typescript-eslint` | 8.73.0 | MIT |
| `vite` | 7.3.8 | MIT |
| `vitest` | 4.1.12 | MIT |
| `workbox-build` | 7.4.1 | MIT |

## Self-hosted MediaPipe assets

The unmodified Google Face Landmarker bundle in `public/mediapipe/face_landmarker.task` is the float16 version 1 download. Its SHA-256 is `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff`. [Upstream bundle](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) · [Google model guide](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker#models)

Google lists Apache License 2.0 on the model cards for all three bundled models. The upstream face geometry metadata is also Apache-2.0, copyright 2020 The MediaPipe Authors. [BlazeFace short range](https://storage.googleapis.com/mediapipe-assets/MediaPipe%20BlazeFace%20Model%20Card%20%28Short%20Range%29.pdf) · [Face Mesh V2](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MediaPipe%20Face%20Mesh%20V2.pdf) · [Blendshape V2](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Blendshape%20V2.pdf) · [Geometry metadata](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/data/geometry_pipeline_metadata_landmarks.pbtxt)

The self-hosted Tasks Vision loaders and WASM come from the locked `@mediapipe/tasks-vision` package. WebGazer supplies its companion MediaPipe Face Mesh 0.4.1633559619 files. Both MediaPipe runtimes carry Apache-2.0. [Distributed licence text](public/mediapipe/LICENSE.txt)

## On-device memory matching

`@huggingface/transformers` (Apache-2.0) runs the sentence-embedding model `Xenova/all-MiniLM-L6-v2`, an ONNX conversion of `sentence-transformers/all-MiniLM-L6-v2` (Apache-2.0), entirely in the browser. The browser downloads the quantized model from Hugging Face on first use and caches it; no user text is sent. [Model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2)

Its bundled dependencies: `onnxruntime-web` and `onnxruntime-common` (MIT), `@huggingface/tokenizers` (Apache-2.0), `@huggingface/jinja` (MIT), `flatbuffers` and `long` (Apache-2.0), `protobufjs` (BSD-3-Clause), `guid-typescript` (ISC) and `platform` (MIT). The ONNX Runtime WebAssembly files are copied from the locked `onnxruntime-web` package into `public/ort/` at build time (`scripts/copy-ort.mjs`) and served from this site.

## Switch-box firmware and emulator

`public/firmware/heard-switch.hex` is compiled from `firmware/heard-switch/heard-switch.ino` (GPL-3.0-or-later) with the Arduino AVR core 1.8.8, whose runtime is LGPL-2.1-or-later; the source is available from the Arduino project. The Hardware Lab runs this file in `avr8js` (MIT, by Uri Shaked / Wokwi). [Arduino AVR core](https://github.com/arduino/ArduinoCore-avr) · [avr8js](https://github.com/wokwi/avr8js)

## WebGazer notice

From `webgazer/LICENSE.md` in the installed package.

> WebGazer.js - Scalable browser-based webcam eye tracking
>
> Copyright (C) 2016-2026 Brown WebGazer Team
>
> This program is free software: you can redistribute it and/or modify
> it under the terms of the GNU General Public License as published by
> the Free Software Foundation, either version 3 of the License, or
> (at your option) any later version.
>
> This program is distributed in the hope that it will be useful,
> but WITHOUT ANY WARRANTY; without even the implied warranty of
> MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
> See the GNU General Public License for more details.
>
> You should have received a copy of the GNU General Public License along with this program. If not, see <http://www.gnu.org/licenses/>.

## Code bundled in the browser and service worker

The gaze adapter loads WebGazer with its local MediaPipe Face Mesh assets. Its npm dependencies include TensorFlow.js 4.22.0, the TensorFlow.js face-landmarks-detection 1.0.6 and face-detection 1.0.3 packages (Copyright 2021 Google LLC), localForage 1.7.3 (Copyright 2014 Mozilla), and regression 2.0.1. TensorFlow.js and the two detection libraries use Apache-2.0. TensorFlow.js Layers includes both Apache-2.0 and MIT code. localForage uses Apache-2.0. The separate Face Landmarker model used for head control is identified above. [Apache License 2.0 text](public/mediapipe/LICENSE.txt)

Workbox 7.4.1 supplies the precaching and routing code in the production service worker. Its MIT permission notice also appears in the installed Workbox packages. The following copyright notices accompany the MIT-licensed browser components.

| Component | Copyright notice |
| --- | --- |
| Workbox and MIT portions of TensorFlow.js Layers | Copyright 2018 Google LLC |
| React, React DOM and Scheduler | Copyright (c) Facebook, Inc. and its affiliates. |
| React Router and React Router DOM | Copyright (c) React Training LLC 2015-2019; Copyright (c) Remix Software Inc. 2020-2021; Copyright (c) Shopify Inc. 2022-2023 |
| qrcode | Copyright (c) 2012 Ryan Day |
| Zod | Copyright (c) 2025 Colin McDonnell |
| regression | Copyright (c) Tom Alexander <me@tomalexander.co.nz> |

> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in
> all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
> THE SOFTWARE.

The idb package carries this ISC notice.

> ISC License (ISC)
> Copyright (c) 2016, Jake Archibald <jaffathecake@gmail.com>
>
> Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
>
> THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

## Transitive dependencies

Versions that share a licence are grouped on one line.

| Package | Locked versions | Licence |
| --- | --- | --- |
| `@adobe/css-tools` | 4.5.0 | MIT |
| `@apideck/better-ajv-errors` | 0.3.7 | MIT |
| `@apidevtools/json-schema-ref-parser` | 9.1.2 | MIT |
| `@asamuzakjp/css-color` | 3.2.0 | MIT |
| `@babel/code-frame` | 7.29.7 | MIT |
| `@babel/compat-data` | 7.29.7 | MIT |
| `@babel/core` | 7.29.13 | MIT |
| `@babel/generator` | 7.29.14 | MIT |
| `@babel/helper-annotate-as-pure` | 7.29.7 | MIT |
| `@babel/helper-compilation-targets` | 7.29.13 | MIT |
| `@babel/helper-create-class-features-plugin` | 7.29.13 | MIT |
| `@babel/helper-create-regexp-features-plugin` | 7.29.14 | MIT |
| `@babel/helper-define-polyfill-provider` | 0.6.8 | MIT |
| `@babel/helper-globals` | 7.29.7 | MIT |
| `@babel/helper-member-expression-to-functions` | 7.29.14 | MIT |
| `@babel/helper-module-imports` | 7.29.7 | MIT |
| `@babel/helper-module-transforms` | 7.29.14 | MIT |
| `@babel/helper-optimise-call-expression` | 7.29.7 | MIT |
| `@babel/helper-plugin-utils` | 7.29.7 | MIT |
| `@babel/helper-remap-async-to-generator` | 7.29.7 | MIT |
| `@babel/helper-replace-supers` | 7.29.7 | MIT |
| `@babel/helper-skip-transparent-expression-wrappers` | 7.29.13 | MIT |
| `@babel/helper-string-parser` | 7.29.14 | MIT |
| `@babel/helper-validator-identifier` | 7.29.7 | MIT |
| `@babel/helper-validator-option` | 7.29.7 | MIT |
| `@babel/helper-wrap-function` | 7.29.14 | MIT |
| `@babel/helpers` | 7.29.14 | MIT |
| `@babel/parser` | 7.29.14 | MIT |
| `@babel/plugin-bugfix-firefox-class-in-computed-class-key` | 7.29.7 | MIT |
| `@babel/plugin-bugfix-safari-class-field-initializer-scope` | 7.29.7 | MIT |
| `@babel/plugin-bugfix-safari-id-destructuring-collision-in-function-expression` | 7.29.7 | MIT |
| `@babel/plugin-bugfix-safari-rest-destructuring-rhs-array` | 7.29.13 | MIT |
| `@babel/plugin-bugfix-v8-spread-parameters-in-optional-chaining` | 7.29.7 | MIT |
| `@babel/plugin-bugfix-v8-static-class-fields-redefine-readonly` | 7.29.7 | MIT |
| `@babel/plugin-proposal-private-property-in-object` | 7.21.0-placeholder-for-preset-env.2 | MIT |
| `@babel/plugin-syntax-import-assertions` | 7.29.7 | MIT |
| `@babel/plugin-syntax-import-attributes` | 7.29.7 | MIT |
| `@babel/plugin-syntax-unicode-sets-regex` | 7.18.6 | MIT |
| `@babel/plugin-transform-arrow-functions` | 7.29.7 | MIT |
| `@babel/plugin-transform-async-generator-functions` | 7.29.7 | MIT |
| `@babel/plugin-transform-async-to-generator` | 7.29.7 | MIT |
| `@babel/plugin-transform-block-scoped-functions` | 7.29.7 | MIT |
| `@babel/plugin-transform-block-scoping` | 7.29.13 | MIT |
| `@babel/plugin-transform-class-properties` | 7.29.7 | MIT |
| `@babel/plugin-transform-class-static-block` | 7.29.14 | MIT |
| `@babel/plugin-transform-classes` | 7.29.11 | MIT |
| `@babel/plugin-transform-computed-properties` | 7.29.7 | MIT |
| `@babel/plugin-transform-destructuring` | 7.29.13 | MIT |
| `@babel/plugin-transform-dotall-regex` | 7.29.7 | MIT |
| `@babel/plugin-transform-duplicate-keys` | 7.29.7 | MIT |
| `@babel/plugin-transform-duplicate-named-capturing-groups-regex` | 7.29.7 | MIT |
| `@babel/plugin-transform-dynamic-import` | 7.29.7 | MIT |
| `@babel/plugin-transform-explicit-resource-management` | 7.29.7 | MIT |
| `@babel/plugin-transform-exponentiation-operator` | 7.29.7 | MIT |
| `@babel/plugin-transform-export-namespace-from` | 7.29.7 | MIT |
| `@babel/plugin-transform-for-of` | 7.29.13 | MIT |
| `@babel/plugin-transform-function-name` | 7.29.7 | MIT |
| `@babel/plugin-transform-json-strings` | 7.29.7 | MIT |
| `@babel/plugin-transform-literals` | 7.29.7 | MIT |
| `@babel/plugin-transform-logical-assignment-operators` | 7.29.7 | MIT |
| `@babel/plugin-transform-member-expression-literals` | 7.29.7 | MIT |
| `@babel/plugin-transform-modules-amd` | 7.29.14 | MIT |
| `@babel/plugin-transform-modules-commonjs` | 7.29.14 | MIT |
| `@babel/plugin-transform-modules-systemjs` | 7.29.8 | MIT |
| `@babel/plugin-transform-modules-umd` | 7.29.14 | MIT |
| `@babel/plugin-transform-named-capturing-groups-regex` | 7.29.7 | MIT |
| `@babel/plugin-transform-new-target` | 7.29.7 | MIT |
| `@babel/plugin-transform-nullish-coalescing-operator` | 7.29.7 | MIT |
| `@babel/plugin-transform-numeric-separator` | 7.29.7 | MIT |
| `@babel/plugin-transform-object-rest-spread` | 7.29.7 | MIT |
| `@babel/plugin-transform-object-super` | 7.29.7 | MIT |
| `@babel/plugin-transform-optional-catch-binding` | 7.29.7 | MIT |
| `@babel/plugin-transform-optional-chaining` | 7.29.7 | MIT |
| `@babel/plugin-transform-parameters` | 7.29.7 | MIT |
| `@babel/plugin-transform-private-methods` | 7.29.7 | MIT |
| `@babel/plugin-transform-private-property-in-object` | 7.29.7 | MIT |
| `@babel/plugin-transform-property-literals` | 7.29.7 | MIT |
| `@babel/plugin-transform-react-jsx-self` | 7.29.7 | MIT |
| `@babel/plugin-transform-react-jsx-source` | 7.29.7 | MIT |
| `@babel/plugin-transform-regenerator` | 7.29.8 | MIT |
| `@babel/plugin-transform-regexp-modifiers` | 7.29.7 | MIT |
| `@babel/plugin-transform-reserved-words` | 7.29.7 | MIT |
| `@babel/plugin-transform-shorthand-properties` | 7.29.7 | MIT |
| `@babel/plugin-transform-spread` | 7.29.11 | MIT |
| `@babel/plugin-transform-sticky-regex` | 7.29.7 | MIT |
| `@babel/plugin-transform-template-literals` | 7.29.7 | MIT |
| `@babel/plugin-transform-typeof-symbol` | 7.29.7 | MIT |
| `@babel/plugin-transform-unicode-escapes` | 7.29.7 | MIT |
| `@babel/plugin-transform-unicode-property-regex` | 7.29.7 | MIT |
| `@babel/plugin-transform-unicode-regex` | 7.29.7 | MIT |
| `@babel/plugin-transform-unicode-sets-regex` | 7.29.7 | MIT |
| `@babel/preset-env` | 7.29.14 | MIT |
| `@babel/preset-modules` | 0.1.6-no-external-plugins | MIT |
| `@babel/runtime` | 7.29.14 | MIT |
| `@babel/template` | 7.29.7 | MIT |
| `@babel/traverse` | 7.29.14 | MIT |
| `@babel/types` | 7.29.14 | MIT |
| `@colors/colors` | 1.5.0, 1.6.0, 1.6.1 | MIT |
| `@csstools/color-helpers` | 5.1.0 | MIT-0 |
| `@csstools/css-calc` | 2.1.4 | MIT |
| `@csstools/css-color-parser` | 3.1.0 | MIT |
| `@csstools/css-parser-algorithms` | 3.0.5 | MIT |
| `@csstools/css-tokenizer` | 3.0.4 | MIT |
| `@dabh/diagnostics` | 2.0.9 | MIT |
| `@electric-sql/pglite` | 0.3.16 | Apache-2.0 |
| `@electric-sql/pglite-tools` | 0.2.21 | Apache-2.0 |
| `@esbuild/aix-ppc64` | 0.28.2 | MIT |
| `@esbuild/android-arm` | 0.28.2 | MIT |
| `@esbuild/android-arm64` | 0.28.2 | MIT |
| `@esbuild/android-x64` | 0.28.2 | MIT |
| `@esbuild/darwin-arm64` | 0.28.2 | MIT |
| `@esbuild/darwin-x64` | 0.28.2 | MIT |
| `@esbuild/freebsd-arm64` | 0.28.2 | MIT |
| `@esbuild/freebsd-x64` | 0.28.2 | MIT |
| `@esbuild/linux-arm` | 0.28.2 | MIT |
| `@esbuild/linux-arm64` | 0.28.2 | MIT |
| `@esbuild/linux-ia32` | 0.28.2 | MIT |
| `@esbuild/linux-loong64` | 0.28.2 | MIT |
| `@esbuild/linux-mips64el` | 0.28.2 | MIT |
| `@esbuild/linux-ppc64` | 0.28.2 | MIT |
| `@esbuild/linux-riscv64` | 0.28.2 | MIT |
| `@esbuild/linux-s390x` | 0.28.2 | MIT |
| `@esbuild/linux-x64` | 0.28.2 | MIT |
| `@esbuild/netbsd-arm64` | 0.28.2 | MIT |
| `@esbuild/netbsd-x64` | 0.28.2 | MIT |
| `@esbuild/openbsd-arm64` | 0.28.2 | MIT |
| `@esbuild/openbsd-x64` | 0.28.2 | MIT |
| `@esbuild/openharmony-arm64` | 0.28.2 | MIT |
| `@esbuild/sunos-x64` | 0.28.2 | MIT |
| `@esbuild/win32-arm64` | 0.28.2 | MIT |
| `@esbuild/win32-ia32` | 0.28.2 | MIT |
| `@esbuild/win32-x64` | 0.28.2 | MIT |
| `@eslint-community/eslint-utils` | 4.10.1 | MIT |
| `@eslint-community/regexpp` | 4.12.3 | MIT |
| `@eslint/config-array` | 0.21.2 | Apache-2.0 |
| `@eslint/config-helpers` | 0.4.2 | Apache-2.0 |
| `@eslint/core` | 0.17.0 | Apache-2.0 |
| `@eslint/eslintrc` | 3.3.7 | MIT |
| `@eslint/object-schema` | 2.1.7 | Apache-2.0 |
| `@eslint/plugin-kit` | 0.4.1 | Apache-2.0 |
| `@firebase/ai` | 3.1.0 | Apache-2.0 |
| `@firebase/analytics` | 0.10.26 | Apache-2.0 |
| `@firebase/analytics-compat` | 0.2.32 | Apache-2.0 |
| `@firebase/analytics-types` | 0.8.5 | Apache-2.0 |
| `@firebase/app` | 0.16.7 | Apache-2.0 |
| `@firebase/app-check` | 0.13.2 | Apache-2.0 |
| `@firebase/app-check-compat` | 0.4.8 | Apache-2.0 |
| `@firebase/app-check-interop-types` | 0.3.5 | Apache-2.0 |
| `@firebase/app-check-types` | 0.5.5 | Apache-2.0 |
| `@firebase/app-compat` | 0.5.23 | Apache-2.0 |
| `@firebase/app-types` | 0.9.6 | Apache-2.0 |
| `@firebase/auth` | 1.13.11 | Apache-2.0 |
| `@firebase/auth-compat` | 0.6.16 | Apache-2.0 |
| `@firebase/auth-interop-types` | 0.2.6 | Apache-2.0 |
| `@firebase/auth-types` | 0.13.2 | Apache-2.0 |
| `@firebase/component` | 0.7.5 | Apache-2.0 |
| `@firebase/crashlytics` | 0.2.0 | Apache-2.0 |
| `@firebase/data-connect` | 0.7.4 | Apache-2.0 |
| `@firebase/database` | 1.1.6 | Apache-2.0 |
| `@firebase/database-compat` | 2.1.8 | Apache-2.0 |
| `@firebase/database-types` | 1.0.22 | Apache-2.0 |
| `@firebase/firestore` | 4.20.0 | Apache-2.0 |
| `@firebase/firestore-compat` | 0.4.18 | Apache-2.0 |
| `@firebase/firestore-types` | 3.0.5 | Apache-2.0 |
| `@firebase/functions` | 0.14.0 | Apache-2.0 |
| `@firebase/functions-compat` | 0.5.0 | Apache-2.0 |
| `@firebase/functions-types` | 0.6.5 | Apache-2.0 |
| `@firebase/installations` | 0.6.24 | Apache-2.0 |
| `@firebase/installations-compat` | 0.2.24 | Apache-2.0 |
| `@firebase/installations-types` | 0.5.5 | Apache-2.0 |
| `@firebase/logger` | 0.5.2 | Apache-2.0 |
| `@firebase/messaging` | 0.13.3 | Apache-2.0 |
| `@firebase/messaging-compat` | 0.2.30 | Apache-2.0 |
| `@firebase/messaging-interop-types` | 0.2.6 | Apache-2.0 |
| `@firebase/performance` | 0.7.14 | Apache-2.0 |
| `@firebase/performance-compat` | 0.2.27 | Apache-2.0 |
| `@firebase/performance-types` | 0.2.5 | Apache-2.0 |
| `@firebase/remote-config` | 0.10.0 | Apache-2.0 |
| `@firebase/remote-config-compat` | 0.2.31 | Apache-2.0 |
| `@firebase/remote-config-types` | 0.5.2 | Apache-2.0 |
| `@firebase/storage` | 0.14.6 | Apache-2.0 |
| `@firebase/storage-compat` | 0.4.6 | Apache-2.0 |
| `@firebase/storage-types` | 0.8.5 | Apache-2.0 |
| `@firebase/util` | 1.15.3 | Apache-2.0 |
| `@firebase/webchannel-wrapper` | 1.0.7 | Apache-2.0 |
| `@google-cloud/cloud-sql-connector` | 1.13.0 | Apache-2.0 |
| `@google-cloud/paginator` | 6.1.0 | Apache-2.0 |
| `@google-cloud/precise-date` | 5.2.0 | Apache-2.0 |
| `@google-cloud/projectify` | 5.2.0 | Apache-2.0 |
| `@google-cloud/promisify` | 5.1.0 | Apache-2.0 |
| `@google-cloud/pubsub` | 5.3.1 | Apache-2.0 |
| `@google-cloud/sql` | 0.32.0 | Apache-2.0 |
| `@googleapis/sqladmin` | 42.0.0 | Apache-2.0 |
| `@grpc/grpc-js` | 1.14.7, 1.9.16 | Apache-2.0 |
| `@grpc/proto-loader` | 0.7.15, 0.8.1 | Apache-2.0 |
| `@hono/node-server` | 2.1.9 | MIT |
| `@humanfs/core` | 0.19.2 | Apache-2.0 |
| `@humanfs/node` | 0.16.8 | Apache-2.0 |
| `@humanfs/types` | 0.15.0 | Apache-2.0 |
| `@humanwhocodes/module-importer` | 1.0.1 | Apache-2.0 |
| `@humanwhocodes/retry` | 0.4.3 | Apache-2.0 |
| `@inquirer/ansi` | 1.0.2 | MIT |
| `@inquirer/checkbox` | 4.3.2 | MIT |
| `@inquirer/confirm` | 5.1.21 | MIT |
| `@inquirer/core` | 10.3.2 | MIT |
| `@inquirer/editor` | 4.2.23 | MIT |
| `@inquirer/expand` | 4.0.23 | MIT |
| `@inquirer/external-editor` | 1.0.3 | MIT |
| `@inquirer/figures` | 1.0.15 | MIT |
| `@inquirer/input` | 4.3.1 | MIT |
| `@inquirer/number` | 3.0.23 | MIT |
| `@inquirer/password` | 4.0.23 | MIT |
| `@inquirer/prompts` | 7.10.1 | MIT |
| `@inquirer/rawlist` | 4.1.11 | MIT |
| `@inquirer/search` | 3.2.2 | MIT |
| `@inquirer/select` | 4.4.2 | MIT |
| `@inquirer/type` | 3.0.10 | MIT |
| `@isaacs/cliui` | 9.0.0 | BlueOak-1.0.0 |
| `@isaacs/cliui` | 8.0.2 | ISC |
| `@isaacs/fs-minipass` | 4.0.1 | ISC |
| `@isaacs/nonrecursive-glob-match` | 1.1.0 | BlueOak-1.0.0 |
| `@jridgewell/gen-mapping` | 0.3.13 | MIT |
| `@jridgewell/remapping` | 2.3.5 | MIT |
| `@jridgewell/resolve-uri` | 3.1.3 | MIT |
| `@jridgewell/source-map` | 0.3.11 | MIT |
| `@jridgewell/sourcemap-codec` | 1.6.0 | MIT |
| `@jridgewell/trace-mapping` | 0.3.31 | MIT |
| `@js-sdsl/ordered-map` | 4.4.2 | MIT |
| `@jsdevtools/ono` | 7.1.3 | MIT |
| `@mediapipe/face_detection` | 0.4.1646425229 | Apache-2.0 |
| `@mediapipe/face_mesh` | 0.4.1633559619 | Apache-2.0 |
| `@modelcontextprotocol/sdk` | 1.32.2 | MIT |
| `@opentelemetry/api` | 1.10.0, 1.9.1 | Apache-2.0 |
| `@opentelemetry/api-logs` | 0.223.0 | Apache-2.0 |
| `@opentelemetry/browser-api` | 0.1.0 | Apache-2.0 |
| `@opentelemetry/browser-instrumentation` | 0.11.0 | Apache-2.0 |
| `@opentelemetry/core` | 1.30.1, 3.1.1 | Apache-2.0 |
| `@opentelemetry/exporter-logs-otlp-http` | 0.301.2 | Apache-2.0 |
| `@opentelemetry/exporter-trace-otlp-proto` | 0.301.2 | Apache-2.0 |
| `@opentelemetry/instrumentation` | 0.301.2 | Apache-2.0 |
| `@opentelemetry/instrumentation-document-load` | 0.70.1 | Apache-2.0 |
| `@opentelemetry/instrumentation-fetch` | 0.301.2 | Apache-2.0 |
| `@opentelemetry/instrumentation-xml-http-request` | 0.301.2 | Apache-2.0 |
| `@opentelemetry/otlp-exporter-base` | 0.301.2 | Apache-2.0 |
| `@opentelemetry/otlp-transformer` | 0.301.2 | Apache-2.0 |
| `@opentelemetry/resources` | 3.1.1 | Apache-2.0 |
| `@opentelemetry/sdk-logs` | 3.1.1 | Apache-2.0 |
| `@opentelemetry/sdk-metrics` | 3.1.1 | Apache-2.0 |
| `@opentelemetry/sdk-trace` | 3.1.1 | Apache-2.0 |
| `@opentelemetry/semantic-conventions` | 1.28.0, 1.39.0, 1.45.0 | Apache-2.0 |
| `@opentelemetry/web-common` | 0.301.2 | Apache-2.0 |
| `@pkgjs/parseargs` | 0.11.0 | MIT |
| `@pnpm/config.env-replace` | 1.1.0 | MIT |
| `@pnpm/network.ca-file` | 1.0.2 | MIT |
| `@pnpm/npm-conf` | 3.0.3 | MIT |
| `@protobufjs/aspromise` | 1.1.2 | BSD-3-Clause |
| `@protobufjs/base64` | 1.1.2 | BSD-3-Clause |
| `@protobufjs/codegen` | 2.0.5 | BSD-3-Clause |
| `@protobufjs/eventemitter` | 1.1.1 | BSD-3-Clause |
| `@protobufjs/fetch` | 1.1.1 | BSD-3-Clause |
| `@protobufjs/float` | 1.0.2 | BSD-3-Clause |
| `@protobufjs/path` | 1.1.2 | BSD-3-Clause |
| `@protobufjs/pool` | 1.1.0 | BSD-3-Clause |
| `@protobufjs/utf8` | 1.1.2 | BSD-3-Clause |
| `@rolldown/pluginutils` | 1.0.0-rc.3 | MIT |
| `@rollup/plugin-babel` | 6.1.0 | MIT |
| `@rollup/plugin-node-resolve` | 16.0.3 | MIT |
| `@rollup/plugin-replace` | 6.0.3 | MIT |
| `@rollup/plugin-terser` | 1.0.2 | MIT |
| `@rollup/pluginutils` | 5.5.1 | MIT |
| `@rollup/rollup-android-arm-eabi` | 4.68.7 | MIT |
| `@rollup/rollup-android-arm64` | 4.68.7 | MIT |
| `@rollup/rollup-android-x64` | 4.68.7 | MIT |
| `@rollup/rollup-darwin-arm64` | 4.68.7 | MIT |
| `@rollup/rollup-darwin-x64` | 4.68.7 | MIT |
| `@rollup/rollup-freebsd-arm64` | 4.68.7 | MIT |
| `@rollup/rollup-freebsd-x64` | 4.68.7 | MIT |
| `@rollup/rollup-linux-arm-gnueabihf` | 4.68.7 | MIT |
| `@rollup/rollup-linux-arm-musleabihf` | 4.68.7 | MIT |
| `@rollup/rollup-linux-arm64-gnu` | 4.68.7 | MIT |
| `@rollup/rollup-linux-arm64-musl` | 4.68.7 | MIT |
| `@rollup/rollup-linux-loong64-gnu` | 4.68.7 | MIT |
| `@rollup/rollup-linux-loong64-musl` | 4.68.7 | MIT |
| `@rollup/rollup-linux-ppc64-gnu` | 4.68.7 | MIT |
| `@rollup/rollup-linux-ppc64-musl` | 4.68.7 | MIT |
| `@rollup/rollup-linux-riscv64-gnu` | 4.68.7 | MIT |
| `@rollup/rollup-linux-riscv64-musl` | 4.68.7 | MIT |
| `@rollup/rollup-linux-s390x-gnu` | 4.68.7 | MIT |
| `@rollup/rollup-linux-x64-gnu` | 4.68.7 | MIT |
| `@rollup/rollup-linux-x64-musl` | 4.68.7 | MIT |
| `@rollup/rollup-openbsd-x64` | 4.68.7 | MIT |
| `@rollup/rollup-openharmony-arm64` | 4.68.7 | MIT |
| `@rollup/rollup-win32-arm64-msvc` | 4.68.7 | MIT |
| `@rollup/rollup-win32-ia32-msvc` | 4.68.7 | MIT |
| `@rollup/rollup-win32-x64-gnu` | 4.68.7 | MIT |
| `@rollup/rollup-win32-x64-msvc` | 4.68.7 | MIT |
| `@sindresorhus/is` | 4.6.0 | MIT |
| `@so-ric/colorspace` | 1.1.6 | MIT |
| `@standard-schema/spec` | 1.1.0 | MIT |
| `@tensorflow-models/face-detection` | 1.0.3 | Apache-2.0 |
| `@tensorflow-models/face-landmarks-detection` | 1.0.6 | Apache-2.0 |
| `@tensorflow/tfjs` | 4.22.0 | Apache-2.0 |
| `@tensorflow/tfjs-backend-cpu` | 4.22.0 | Apache-2.0 |
| `@tensorflow/tfjs-backend-webgl` | 4.22.0 | Apache-2.0 |
| `@tensorflow/tfjs-converter` | 4.22.0 | Apache-2.0 |
| `@tensorflow/tfjs-core` | 4.22.0 | Apache-2.0 |
| `@tensorflow/tfjs-data` | 4.22.0 | Apache-2.0 |
| `@tensorflow/tfjs-layers` | 4.22.0 | Apache-2.0 AND MIT |
| `@trickfilm400/rollup-plugin-off-main-thread` | 3.0.0-pre1 | Apache-2.0 |
| `@types/aria-query` | 5.0.4 | MIT |
| `@types/babel__core` | 7.20.5 | MIT |
| `@types/babel__generator` | 7.27.0 | MIT |
| `@types/babel__template` | 7.4.4 | MIT |
| `@types/babel__traverse` | 7.28.0 | MIT |
| `@types/chai` | 5.2.3 | MIT |
| `@types/deep-eql` | 4.0.2 | MIT |
| `@types/estree` | 1.0.10 | MIT |
| `@types/json-schema` | 7.0.15 | MIT |
| `@types/long` | 4.0.2 | MIT |
| `@types/node-fetch` | 2.6.13 | MIT |
| `@types/offscreencanvas` | 2019.3.0, 2019.7.3 | MIT |
| `@types/prop-types` | 15.7.15 | MIT |
| `@types/resolve` | 1.20.2 | MIT |
| `@types/seedrandom` | 2.4.34 | MIT |
| `@types/triple-beam` | 1.3.5 | MIT |
| `@types/trusted-types` | 2.0.7 | MIT |
| `@typescript-eslint/eslint-plugin` | 8.73.0 | MIT |
| `@typescript-eslint/parser` | 8.73.0 | MIT |
| `@typescript-eslint/project-service` | 8.73.0 | MIT |
| `@typescript-eslint/scope-manager` | 8.73.0 | MIT |
| `@typescript-eslint/tsconfig-utils` | 8.73.0 | MIT |
| `@typescript-eslint/type-utils` | 8.73.0 | MIT |
| `@typescript-eslint/types` | 8.73.0 | MIT |
| `@typescript-eslint/typescript-estree` | 8.73.0 | MIT |
| `@typescript-eslint/utils` | 8.73.0 | MIT |
| `@typescript-eslint/visitor-keys` | 8.73.0 | MIT |
| `@vitest/expect` | 4.1.12 | MIT |
| `@vitest/mocker` | 4.1.12 | MIT |
| `@vitest/pretty-format` | 4.1.12 | MIT |
| `@vitest/runner` | 4.1.12 | MIT |
| `@vitest/snapshot` | 4.1.12 | MIT |
| `@vitest/spy` | 4.1.12 | MIT |
| `@vitest/utils` | 4.1.12 | MIT |
| `@webgpu/types` | 0.1.38 | BSD-3-Clause |
| `abbrev` | 5.0.0 | ISC |
| `abort-controller` | 3.0.0 | MIT |
| `accepts` | 1.3.8, 2.0.0 | MIT |
| `acorn` | 8.19.0 | MIT |
| `acorn-jsx` | 5.3.2 | MIT |
| `agent-base` | 7.1.4 | MIT |
| `ajv` | 6.15.0, 8.20.0 | MIT |
| `ajv-formats` | 2.1.1, 3.0.1 | MIT |
| `ansi-align` | 3.0.1 | ISC |
| `ansi-escapes` | 7.3.0 | MIT |
| `ansi-regex` | 5.0.1, 6.6.0 | MIT |
| `ansi-styles` | 4.3.0, 5.2.0, 6.2.3 | MIT |
| `any-promise` | 1.3.0 | MIT |
| `archiver` | 7.0.1 | MIT |
| `archiver-utils` | 5.0.2 | MIT |
| `argparse` | 1.0.10 | MIT |
| `argparse` | 2.0.1 | Python-2.0 |
| `aria-query` | 5.3.0, 5.3.2 | Apache-2.0 |
| `array-buffer-byte-length` | 1.0.2 | MIT |
| `array-flatten` | 1.1.1 | MIT |
| `array-includes` | 3.2.0 | MIT |
| `array.prototype.flat` | 1.3.3 | MIT |
| `array.prototype.flatmap` | 1.3.3 | MIT |
| `arraybuffer.prototype.slice` | 1.0.4 | MIT |
| `arrify` | 2.0.1 | MIT |
| `as-array` | 2.0.0 | MIT |
| `assertion-error` | 2.0.1 | MIT |
| `ast-types-flow` | 0.0.8 | MIT |
| `async` | 3.2.6 | MIT |
| `async-function` | 1.0.0 | MIT |
| `async-lock` | 1.4.1 | MIT |
| `asynckit` | 0.4.0 | MIT |
| `at-least-node` | 1.0.0 | ISC |
| `available-typed-arrays` | 1.0.7 | MIT |
| `axe-core` | 4.14.1 | MPL-2.0 |
| `axobject-query` | 4.1.0 | Apache-2.0 |
| `b4a` | 1.9.0 | Apache-2.0 |
| `babel-plugin-polyfill-corejs2` | 0.4.17 | MIT |
| `babel-plugin-polyfill-corejs3` | 0.14.2 | MIT |
| `babel-plugin-polyfill-regenerator` | 0.6.8 | MIT |
| `balanced-match` | 1.0.2, 4.0.4 | MIT |
| `bare-buffer` | 3.7.3 | Apache-2.0 |
| `bare-events` | 2.9.2 | Apache-2.0 |
| `bare-fs` | 4.8.5 | Apache-2.0 |
| `bare-path` | 3.1.3 | Apache-2.0 |
| `bare-stream` | 2.13.4 | Apache-2.0 |
| `bare-url` | 2.5.8 | Apache-2.0 |
| `base64-js` | 1.5.1 | MIT |
| `baseline-browser-mapping` | 2.11.38 | Apache-2.0 |
| `basic-auth` | 2.0.1 | MIT |
| `basic-auth-connect` | 1.1.0 | MIT |
| `bignumber.js` | 9.3.1 | MIT |
| `bl` | 4.1.0 | MIT |
| `body-parser` | 1.20.9, 2.4.0 | MIT |
| `boxen` | 5.1.2 | MIT |
| `brace-expansion` | 1.1.22, 2.1.8, 5.0.13 | MIT |
| `browserslist` | 4.29.6 | MIT |
| `buffer` | 5.7.1, 6.0.3 | MIT |
| `buffer-crc32` | 1.0.0 | MIT |
| `buffer-equal-constant-time` | 1.0.1 | BSD-3-Clause |
| `buffer-from` | 1.1.2 | MIT |
| `bytes` | 3.1.2 | MIT |
| `call-bind` | 1.0.9 | MIT |
| `call-bind-apply-helpers` | 1.0.2 | MIT |
| `call-bound` | 1.0.4 | MIT |
| `call-me-maybe` | 1.0.2 | MIT |
| `callsites` | 3.1.0 | MIT |
| `camelcase` | 5.3.1, 6.3.0 | MIT |
| `caniuse-lite` | 1.0.30001826 | CC-BY-4.0 |
| `chai` | 6.3.0 | MIT |
| `chalk` | 4.1.2, 5.6.2 | MIT |
| `char-regex` | 1.0.2 | MIT |
| `chardet` | 2.2.0 | MIT |
| `chokidar` | 4.0.3 | MIT |
| `chownr` | 3.0.0 | BlueOak-1.0.0 |
| `ci-info` | 2.0.0 | MIT |
| `cjs-module-lexer` | 2.3.0 | MIT |
| `cjson` | 0.3.3 | MIT |
| `cli-boxes` | 2.2.1 | MIT |
| `cli-cursor` | 3.1.0 | MIT |
| `cli-highlight` | 2.1.11 | ISC |
| `cli-spinners` | 2.9.2 | MIT |
| `cli-table3` | 0.6.5 | MIT |
| `cli-width` | 4.1.0 | ISC |
| `cliui` | 6.0.0, 7.0.4, 8.0.1 | ISC |
| `clone` | 1.0.4 | MIT |
| `color` | 5.0.3 | MIT |
| `color-convert` | 2.0.1, 3.1.3 | MIT |
| `color-name` | 1.1.4, 2.1.1 | MIT |
| `color-string` | 2.1.4 | MIT |
| `colorette` | 2.0.20 | MIT |
| `combined-stream` | 1.0.8 | MIT |
| `commander` | 10.0.1, 2.20.3, 5.1.0 | MIT |
| `common-tags` | 1.8.2 | MIT |
| `compress-commons` | 6.0.2 | MIT |
| `compressible` | 2.0.18 | MIT |
| `compression` | 1.8.2 | MIT |
| `concat-map` | 0.0.1 | MIT |
| `config-chain` | 1.1.13 | MIT |
| `configstore` | 5.0.1 | BSD-2-Clause |
| `connect` | 3.7.0 | MIT |
| `content-disposition` | 0.5.4, 2.0.1 | MIT |
| `content-type` | 1.0.5, 2.1.0 | MIT |
| `convert-source-map` | 2.0.0 | MIT |
| `cookie` | 0.7.2, 1.1.1 | MIT |
| `cookie-signature` | 1.0.7, 1.2.2 | MIT |
| `core-js` | 3.29.1 | MIT |
| `core-js-compat` | 3.51.0 | MIT |
| `core-util-is` | 1.0.3 | MIT |
| `cors` | 2.8.6 | MIT |
| `crc-32` | 1.2.2 | Apache-2.0 |
| `crc32-stream` | 6.0.0 | MIT |
| `cross-env` | 7.0.3 | MIT |
| `cross-spawn` | 7.0.6 | MIT |
| `crypto-random-string` | 2.0.0 | MIT |
| `css.escape` | 1.5.1 | MIT |
| `cssstyle` | 4.6.0 | MIT |
| `csstype` | 3.2.4 | MIT |
| `csv-parse` | 7.0.3 | MIT |
| `damerau-levenshtein` | 1.0.8 | BSD-2-Clause |
| `data-uri-to-buffer` | 4.0.1 | MIT |
| `data-urls` | 5.0.0 | MIT |
| `data-view-buffer` | 1.0.2 | MIT |
| `data-view-byte-length` | 1.0.2 | MIT |
| `data-view-byte-offset` | 1.0.1 | MIT |
| `debug` | 2.6.9, 4.3.1, 4.4.3 | MIT |
| `decamelize` | 1.2.0 | MIT |
| `decimal.js` | 10.6.0 | MIT |
| `deep-extend` | 0.6.0 | MIT |
| `deep-freeze` | 0.0.1 | public domain |
| `deep-is` | 0.1.4 | MIT |
| `deepmerge` | 4.3.1 | MIT |
| `defaults` | 1.0.4 | MIT |
| `define-data-property` | 1.1.4 | MIT |
| `define-properties` | 1.2.1 | MIT |
| `delayed-stream` | 1.0.0 | MIT |
| `depd` | 2.0.0 | MIT |
| `dequal` | 2.0.3 | MIT |
| `destroy` | 1.2.0 | MIT |
| `dijkstrajs` | 1.0.3 | MIT |
| `discontinuous-range` | 1.0.0 | MIT |
| `dom-accessibility-api` | 0.5.16, 0.6.3 | MIT |
| `dot-prop` | 5.3.0 | MIT |
| `dunder-proto` | 1.0.1 | MIT |
| `duplexify` | 4.1.3 | MIT |
| `eastasianwidth` | 0.2.0 | MIT |
| `ecdsa-sig-formatter` | 1.0.11 | Apache-2.0 |
| `ee-first` | 1.1.1 | MIT |
| `ejs` | 3.1.10 | Apache-2.0 |
| `electron-to-chromium` | 1.5.491 | ISC |
| `emoji-regex` | 8.0.0, 9.2.2 | MIT |
| `emojilib` | 2.4.0 | MIT |
| `enabled` | 2.0.0 | MIT |
| `encodeurl` | 1.0.4, 2.0.3 | MIT |
| `end-of-stream` | 1.4.5 | MIT |
| `entities` | 6.0.1 | BSD-2-Clause |
| `env-paths` | 2.2.1 | MIT |
| `environment` | 1.1.0 | MIT |
| `es-abstract` | 1.24.2 | MIT |
| `es-abstract-get` | 1.0.0 | MIT |
| `es-define-property` | 1.0.1 | MIT |
| `es-errors` | 1.3.0 | MIT |
| `es-module-lexer` | 2.3.2, 3.0.5 | MIT |
| `es-object-atoms` | 1.1.2 | MIT |
| `es-set-tostringtag` | 2.1.0 | MIT |
| `es-shim-unscopables` | 1.1.0 | MIT |
| `es-to-primitive` | 1.3.4 | MIT |
| `esbuild` | 0.28.2 | MIT |
| `escalade` | 3.2.0 | MIT |
| `escape-goat` | 2.1.1 | MIT |
| `escape-html` | 1.0.3 | MIT |
| `escape-string-regexp` | 4.0.0 | MIT |
| `eslint-scope` | 8.4.0 | BSD-2-Clause |
| `eslint-visitor-keys` | 3.4.3, 4.2.1, 5.0.1 | Apache-2.0 |
| `espree` | 10.4.0 | BSD-2-Clause |
| `esquery` | 1.7.0 | BSD-3-Clause |
| `esrecurse` | 4.3.0 | BSD-2-Clause |
| `estraverse` | 5.3.0 | BSD-2-Clause |
| `estree-walker` | 2.0.2, 3.0.3 | MIT |
| `esutils` | 2.0.3 | BSD-2-Clause |
| `eta` | 4.6.0 | MIT |
| `etag` | 1.8.1 | MIT |
| `event-target-shim` | 5.0.1 | MIT |
| `events` | 3.3.0 | MIT |
| `events-listener` | 1.1.0 | MIT |
| `events-universal` | 1.0.1 | Apache-2.0 |
| `eventsource` | 3.0.7 | MIT |
| `eventsource-parser` | 3.1.1 | MIT |
| `exegesis` | 4.3.0 | MIT |
| `exegesis-express` | 4.0.0 | MIT |
| `expect-type` | 1.4.0 | Apache-2.0 |
| `exponential-backoff` | 3.1.3 | Apache-2.0 |
| `express` | 4.22.3, 5.3.0 | MIT |
| `express-rate-limit` | 8.7.5 | MIT |
| `extend` | 3.0.2 | MIT |
| `fast-deep-equal` | 3.1.3 | MIT |
| `fast-fifo` | 1.3.2 | MIT |
| `fast-json-stable-stringify` | 2.1.0 | MIT |
| `fast-levenshtein` | 2.0.6 | MIT |
| `fast-uri` | 3.1.9 | BSD-3-Clause |
| `faye-websocket` | 0.11.4 | Apache-2.0 |
| `fdir` | 6.5.0 | MIT |
| `fecha` | 4.2.3 | MIT |
| `fetch-blob` | 3.2.0 | MIT |
| `file-entry-cache` | 8.0.0 | MIT |
| `filelist` | 1.0.6 | Apache-2.0 |
| `finalhandler` | 1.1.2, 1.3.2, 2.1.1 | MIT |
| `find-up` | 4.1.0, 5.0.0 | MIT |
| `flat-cache` | 4.0.1 | MIT |
| `flatted` | 3.4.4 | ISC |
| `fn.name` | 1.1.0 | MIT |
| `for-each` | 0.3.5 | MIT |
| `foreground-child` | 3.3.1 | ISC |
| `form-data` | 4.0.6 | MIT |
| `formdata-polyfill` | 4.0.10 | MIT |
| `forwarded` | 0.2.0 | MIT |
| `fresh` | 0.5.2, 2.0.0 | MIT |
| `fs-extra` | 10.1.0, 9.1.0 | MIT |
| `fs.realpath` | 1.0.0 | ISC |
| `fsevents` | 2.3.3 | MIT |
| `function-bind` | 1.1.2 | MIT |
| `function.prototype.name` | 1.2.0 | MIT |
| `functions-have-names` | 1.2.3 | MIT |
| `fuzzy` | 0.1.3 | MIT |
| `gaxios` | 6.7.1, 7.1.3, 7.3.1, 8.3.3 | Apache-2.0 |
| `gcp-metadata` | 6.1.1, 8.1.2, 8.1.4, 9.2.3 | Apache-2.0 |
| `generator-function` | 2.0.1 | MIT |
| `gensync` | 1.0.0-beta.2 | MIT |
| `get-caller-file` | 2.0.5 | ISC |
| `get-intrinsic` | 1.3.0 | MIT |
| `get-own-enumerable-property-symbols` | 3.0.2 | ISC |
| `get-proto` | 1.0.1 | MIT |
| `get-symbol-description` | 1.1.0 | MIT |
| `glob` | 11.1.0 | BlueOak-1.0.0 |
| `glob` | 10.5.0, 7.2.3 | ISC |
| `glob-parent` | 6.0.2 | ISC |
| `glob-slash` | 1.0.0 | MIT |
| `glob-slasher` | 1.0.1 | MIT |
| `global-dirs` | 3.0.1 | MIT |
| `globals` | 14.0.0 | MIT |
| `globalthis` | 1.0.4 | MIT |
| `google-auth-library` | 10.5.0, 10.9.1, 11.3.4, 9.15.1 | Apache-2.0 |
| `google-gax` | 5.0.8, 6.17.0 | Apache-2.0 |
| `google-logging-utils` | 0.0.2, 1.1.3, 2.2.0 | Apache-2.0 |
| `googleapis-common` | 9.3.1 | Apache-2.0 |
| `gopd` | 1.2.0 | MIT |
| `graceful-fs` | 4.2.12 | BlueOak-1.0.0 |
| `graceful-fs` | 4.2.10 | ISC |
| `gtoken` | 7.1.0, 8.0.0 | MIT |
| `has-bigints` | 1.1.0 | MIT |
| `has-flag` | 4.0.0 | MIT |
| `has-property-descriptors` | 1.0.2 | MIT |
| `has-proto` | 1.2.0 | MIT |
| `has-symbols` | 1.1.0 | MIT |
| `has-tostringtag` | 1.0.2 | MIT |
| `has-yarn` | 2.1.0 | MIT |
| `hasown` | 2.0.4 | MIT |
| `heap-js` | 2.7.1 | BSD-3-Clause |
| `hermes-estree` | 0.25.1 | MIT |
| `hermes-parser` | 0.25.1 | MIT |
| `highlight.js` | 10.7.3 | BSD-3-Clause |
| `hono` | 4.13.19 | MIT |
| `html-encoding-sniffer` | 4.0.0 | MIT |
| `http-errors` | 2.0.1 | MIT |
| `http-parser-js` | 0.5.10 | MIT |
| `http-proxy-agent` | 7.0.2 | MIT |
| `https-proxy-agent` | 7.0.6 | MIT |
| `iconv-lite` | 0.4.24, 0.6.3, 0.7.3 | MIT |
| `idb` | 7.1.1 | ISC |
| `ieee754` | 1.2.1 | BSD-3-Clause |
| `ignore` | 5.3.2, 7.0.16 | MIT |
| `immediate` | 3.0.6 | MIT |
| `import-fresh` | 3.3.1 | MIT |
| `import-in-the-middle` | 3.6.0 | Apache-2.0 |
| `import-lazy` | 2.1.0 | MIT |
| `imurmurhash` | 0.1.4 | MIT |
| `indent-string` | 4.0.0 | MIT |
| `inflight` | 1.0.6 | ISC |
| `inherits` | 2.0.4 | ISC |
| `ini` | 1.3.8, 2.0.0 | ISC |
| `install-artifact-from-github` | 1.8.1 | BSD-3-Clause |
| `internal-slot` | 1.1.0 | MIT |
| `ip-address` | 10.7.6 | MIT |
| `ip-regex` | 2.1.0 | MIT |
| `ipaddr.js` | 1.9.1 | MIT |
| `is-array-buffer` | 3.0.5 | MIT |
| `is-async-function` | 2.1.1 | MIT |
| `is-bigint` | 1.1.0 | MIT |
| `is-boolean-object` | 1.2.2 | MIT |
| `is-callable` | 1.2.7 | MIT |
| `is-ci` | 2.0.0 | MIT |
| `is-core-module` | 2.18.0 | MIT |
| `is-data-view` | 1.0.2 | MIT |
| `is-date-object` | 1.1.0 | MIT |
| `is-document.all` | 1.0.0 | MIT |
| `is-extglob` | 2.1.1 | MIT |
| `is-finalizationregistry` | 1.1.1 | MIT |
| `is-fullwidth-code-point` | 3.0.0 | MIT |
| `is-generator-function` | 1.1.2 | MIT |
| `is-glob` | 4.0.3 | MIT |
| `is-installed-globally` | 0.4.0 | MIT |
| `is-interactive` | 1.0.0 | MIT |
| `is-map` | 2.0.3 | MIT |
| `is-module` | 1.0.0 | MIT |
| `is-negative-zero` | 2.0.3 | MIT |
| `is-npm` | 5.0.0 | MIT |
| `is-number-object` | 1.1.1 | MIT |
| `is-obj` | 1.0.1, 2.0.0 | MIT |
| `is-path-inside` | 3.0.3 | MIT |
| `is-potential-custom-element-name` | 1.0.1 | MIT |
| `is-promise` | 4.0.0 | MIT |
| `is-regex` | 1.2.1 | MIT |
| `is-regexp` | 1.0.0 | MIT |
| `is-set` | 2.0.3 | MIT |
| `is-shared-array-buffer` | 1.0.4 | MIT |
| `is-stream` | 2.0.1 | MIT |
| `is-stream-ended` | 0.1.4 | MIT |
| `is-string` | 1.1.1 | MIT |
| `is-symbol` | 1.1.1 | MIT |
| `is-typed-array` | 1.1.15 | MIT |
| `is-typedarray` | 1.0.0 | MIT |
| `is-unicode-supported` | 0.1.0 | MIT |
| `is-url` | 1.2.4 | MIT |
| `is-weakmap` | 2.0.2 | MIT |
| `is-weakref` | 1.1.1 | MIT |
| `is-weakset` | 2.0.4 | MIT |
| `is-wsl` | 1.1.0 | MIT |
| `is-yarn-global` | 0.3.0 | MIT |
| `is2` | 2.0.1 | MIT |
| `isarray` | 0.0.1, 1.0.0, 2.0.5 | MIT |
| `isexe` | 4.0.0 | BlueOak-1.0.0 |
| `isexe` | 2.0.0 | ISC |
| `isomorphic-fetch` | 3.0.0 | MIT |
| `jackspeak` | 3.4.3, 4.2.3 | BlueOak-1.0.0 |
| `jake` | 10.9.4 | Apache-2.0 |
| `jju` | 1.4.0 | MIT |
| `join-path` | 1.1.1 | MIT |
| `jose` | 6.2.18 | MIT |
| `js-tokens` | 4.0.0 | MIT |
| `js-yaml` | 4.3.2 | MIT |
| `jsesc` | 3.1.0 | MIT |
| `json-bigint` | 1.0.0 | MIT |
| `json-buffer` | 3.0.1 | MIT |
| `json-parse-helpfulerror` | 1.0.3 | MIT |
| `json-ptr` | 3.1.1 | MIT |
| `json-schema-traverse` | 0.4.1, 1.0.0 | MIT |
| `json-schema-typed` | 8.0.2 | BSD-2-Clause |
| `json-stable-stringify-without-jsonify` | 1.0.1 | MIT |
| `json5` | 2.2.3 | MIT |
| `jsonfile` | 6.2.1 | MIT |
| `jsonpointer` | 5.0.1 | MIT |
| `jsonwebtoken` | 9.0.3 | MIT |
| `jsx-ast-utils` | 3.3.5 | MIT |
| `jwa` | 2.0.1 | MIT |
| `jws` | 4.0.1 | MIT |
| `keyv` | 4.5.4 | MIT |
| `kuler` | 2.0.0 | MIT |
| `language-subtag-registry` | 0.3.23 | CC0-1.0 |
| `language-tags` | 1.0.9 | MIT |
| `lazystream` | 1.0.1 | MIT |
| `leven` | 3.1.0 | MIT |
| `levn` | 0.4.1 | MIT |
| `libsodium` | 0.7.16 | ISC |
| `libsodium-wrappers` | 0.7.16 | ISC |
| `lie` | 3.1.1 | MIT |
| `localforage` | 1.7.3 | Apache-2.0 |
| `locate-path` | 5.0.0, 6.0.0 | MIT |
| `lodash` | 4.18.1 | MIT |
| `lodash._objecttypes` | 2.4.1 | MIT |
| `lodash.camelcase` | 4.3.0 | MIT |
| `lodash.debounce` | 4.0.8 | MIT |
| `lodash.includes` | 4.3.0 | MIT |
| `lodash.isboolean` | 3.0.3 | MIT |
| `lodash.isinteger` | 4.0.4 | MIT |
| `lodash.isnumber` | 3.0.3 | MIT |
| `lodash.isobject` | 2.4.1 | MIT |
| `lodash.isplainobject` | 4.0.6 | MIT |
| `lodash.isstring` | 4.0.1 | MIT |
| `lodash.merge` | 4.6.2 | MIT |
| `lodash.once` | 4.1.1 | MIT |
| `lodash.snakecase` | 4.1.1 | MIT |
| `log-symbols` | 4.1.0 | MIT |
| `logform` | 2.7.0 | MIT |
| `long` | 4.0.0, 5.3.2 | Apache-2.0 |
| `loose-envify` | 1.4.0 | MIT |
| `lru-cache` | 11.5.3 | BlueOak-1.0.0 |
| `lru-cache` | 10.4.3, 5.1.1 | ISC |
| `lsofi` | 2.0.0 | MIT |
| `lz-string` | 1.5.0 | MIT |
| `magic-string` | 0.30.21 | MIT |
| `make-dir` | 3.1.0 | MIT |
| `marked` | 13.0.3 | MIT |
| `marked-terminal` | 7.3.1 | MIT |
| `math-intrinsics` | 1.1.0 | MIT |
| `media-typer` | 0.3.0, 1.1.1 | MIT |
| `merge-descriptors` | 1.0.3, 2.0.0 | MIT |
| `methods` | 1.1.2 | MIT |
| `mime` | 1.6.0 | MIT |
| `mime-db` | 1.52.0, 1.54.0 | MIT |
| `mime-types` | 2.1.35, 3.0.2 | MIT |
| `mimic-fn` | 2.1.0 | MIT |
| `min-indent` | 1.0.1 | MIT |
| `minimatch` | 10.2.6, 11.0.9 | BlueOak-1.0.0 |
| `minimatch` | 3.1.5, 5.1.9, 6.2.3, 9.0.9 | ISC |
| `minimist` | 1.2.8 | MIT |
| `minipass` | 7.1.3 | BlueOak-1.0.0 |
| `minizlib` | 3.1.0 | MIT |
| `module-details-from-path` | 1.0.4 | MIT |
| `moo` | 0.5.3 | BSD-3-Clause |
| `morgan` | 1.12.1 | MIT |
| `ms` | 2.0.0, 2.1.2, 2.1.3 | MIT |
| `mute-stream` | 2.0.0 | ISC |
| `mz` | 2.7.0 | MIT |
| `nan` | 2.30.0 | MIT |
| `nanoid` | 3.3.20 | MIT |
| `natural-compare` | 1.4.0 | MIT |
| `nearley` | 2.20.1 | MIT |
| `negotiator` | 0.6.3, 0.6.4, 1.1.0 | MIT |
| `node-domexception` | 1.0.0 | MIT |
| `node-emoji` | 2.2.0 | MIT |
| `node-fetch` | 2.6.13, 2.7.0, 3.3.2 | MIT |
| `node-gyp` | 13.1.0 | MIT |
| `node-releases` | 2.0.65 | MIT |
| `nopt` | 10.0.1 | ISC |
| `normalize-path` | 3.0.0 | MIT |
| `nwsapi` | 2.2.28 | MIT |
| `object-assign` | 4.1.1 | MIT |
| `object-hash` | 3.0.0 | MIT |
| `object-inspect` | 1.14.0 | MIT |
| `object-keys` | 1.1.1 | MIT |
| `object.assign` | 4.1.7 | MIT |
| `object.fromentries` | 2.0.8 | MIT |
| `object.values` | 1.2.1 | MIT |
| `obug` | 2.2.1 | MIT |
| `on-finished` | 2.3.0, 2.4.2 | MIT |
| `on-headers` | 1.1.0 | MIT |
| `once` | 1.4.0 | ISC |
| `one-time` | 1.0.0 | MIT |
| `onetime` | 5.1.2 | MIT |
| `open` | 6.4.0 | MIT |
| `openapi3-ts` | 3.2.0 | MIT |
| `optionator` | 0.9.4 | MIT |
| `ora` | 5.4.1 | MIT |
| `own-keys` | 1.0.2 | MIT |
| `p-defer` | 3.0.0 | MIT |
| `p-limit` | 2.3.0, 3.1.0 | MIT |
| `p-locate` | 4.1.0, 5.0.0 | MIT |
| `p-throttle` | 8.1.1 | MIT |
| `p-try` | 2.2.0 | MIT |
| `package-json-from-dist` | 1.0.1 | BlueOak-1.0.0 |
| `parent-module` | 1.0.1 | MIT |
| `parse5` | 5.1.1, 6.0.1, 7.3.0 | MIT |
| `parse5-htmlparser2-tree-adapter` | 6.0.1 | MIT |
| `parseurl` | 1.3.3 | MIT |
| `path-exists` | 4.0.0 | MIT |
| `path-is-absolute` | 1.0.1 | MIT |
| `path-key` | 3.1.1 | MIT |
| `path-parse` | 1.0.7 | MIT |
| `path-scurry` | 1.11.1, 2.0.2 | BlueOak-1.0.0 |
| `path-to-regexp` | 0.1.13, 1.9.0, 8.4.2 | MIT |
| `pathe` | 2.0.3 | MIT |
| `pg` | 8.23.1 | MIT |
| `pg-cloudflare` | 1.4.1 | MIT |
| `pg-connection-string` | 2.14.1 | MIT |
| `pg-gateway` | 0.3.0-beta.4 | MIT |
| `pg-int8` | 1.0.1 | ISC |
| `pg-pool` | 3.14.0 | MIT |
| `pg-protocol` | 1.16.1 | MIT |
| `pg-types` | 2.2.0 | MIT |
| `pglite-2 (npm alias for @electric-sql/pglite)` | 0.2.17 | Apache-2.0 |
| `pgpass` | 1.0.5 | MIT |
| `picocolors` | 1.1.1 | ISC |
| `picomatch` | 4.0.7 | MIT |
| `pkce-challenge` | 5.0.1 | MIT |
| `pngjs` | 5.0.0 | MIT |
| `portfinder` | 1.0.38 | MIT |
| `possible-typed-array-names` | 1.1.0 | MIT |
| `postcss` | 8.5.33 | MIT |
| `postgres-array` | 2.0.0 | MIT |
| `postgres-bytea` | 1.0.1 | MIT |
| `postgres-date` | 1.0.7 | MIT |
| `postgres-interval` | 1.2.0 | MIT |
| `prelude-ls` | 1.2.1 | MIT |
| `pretty-bytes` | 5.6.0, 6.1.1 | MIT |
| `pretty-format` | 27.5.1 | MIT |
| `proc-log` | 7.0.0 | ISC |
| `process` | 0.11.10 | MIT |
| `process-nextick-args` | 2.0.1 | MIT |
| `progress` | 2.0.3 | MIT |
| `promise-breaker` | 6.0.0 | MIT |
| `proto-list` | 1.2.4 | ISC |
| `proto3-json-serializer` | 3.0.4, 4.1.0 | Apache-2.0 |
| `protobufjs` | 7.6.6 | BSD-3-Clause |
| `proxy-addr` | 2.0.8 | MIT |
| `punycode` | 2.3.1 | MIT |
| `pupa` | 2.1.1 | MIT |
| `qs` | 6.16.2 | BSD-3-Clause |
| `railroad-diagrams` | 1.0.0 | CC0-1.0 |
| `randexp` | 0.4.6 | MIT |
| `range-parser` | 1.2.1 | MIT |
| `raw-body` | 2.5.3, 3.0.2 | MIT |
| `rc` | 1.2.8 | (BSD-2-Clause OR MIT OR Apache-2.0) |
| `re2` | 1.27.2 | BSD-3-Clause |
| `re2js` | 2.10.0 | MIT |
| `react-is` | 17.0.2 | MIT |
| `react-refresh` | 0.18.0 | MIT |
| `react-router` | 7.18.6 | MIT |
| `readable-stream` | 2.3.8, 3.6.2, 4.8.0 | MIT |
| `readdir-glob` | 1.1.3 | Apache-2.0 |
| `readdirp` | 4.1.2 | MIT |
| `redent` | 3.0.0 | MIT |
| `reflect.getprototypeof` | 1.0.10 | MIT |
| `regenerate` | 1.5.0 | MIT |
| `regenerate-unicode-properties` | 10.3.0 | MIT |
| `regenerator-runtime` | 0.13.11 | MIT |
| `regexp.prototype.flags` | 1.5.4 | MIT |
| `regexpu-core` | 6.5.4 | MIT |
| `registry-auth-token` | 5.1.1 | MIT |
| `registry-url` | 5.1.0 | MIT |
| `regjsgen` | 0.8.0 | MIT |
| `regjsparser` | 0.14.1 | BSD-2-Clause |
| `regression` | 2.0.1 | MIT |
| `require-directory` | 2.1.1 | MIT |
| `require-from-string` | 2.0.2 | MIT |
| `require-in-the-middle` | 8.0.1 | MIT |
| `require-main-filename` | 2.0.0 | ISC |
| `resolve` | 1.22.14 | MIT |
| `resolve-from` | 4.0.0 | MIT |
| `restore-cursor` | 3.1.0 | MIT |
| `ret` | 0.1.15 | MIT |
| `retry` | 0.13.1 | MIT |
| `retry-request` | 8.0.4, 9.1.0 | MIT |
| `rimraf` | 3.0.2, 5.0.10 | ISC |
| `rollup` | 4.68.7 | MIT |
| `router` | 2.3.0 | MIT |
| `rrweb-cssom` | 0.8.0 | MIT |
| `safe-array-concat` | 1.1.4 | MIT |
| `safe-buffer` | 5.1.2, 5.2.1 | MIT |
| `safe-push-apply` | 1.0.0 | MIT |
| `safe-regex-test` | 1.1.0 | MIT |
| `safe-stable-stringify` | 2.5.0 | MIT |
| `safer-buffer` | 2.1.2 | MIT |
| `saxes` | 6.0.0 | ISC |
| `scheduler` | 0.23.2 | MIT |
| `seedrandom` | 3.0.5 | MIT |
| `semver` | 6.3.2, 7.8.6 | ISC |
| `semver-diff` | 3.1.1 | MIT |
| `send` | 0.19.2, 1.2.1 | MIT |
| `serialize-javascript` | 7.1.4 | BSD-3-Clause |
| `serve-static` | 1.16.3, 2.2.1 | MIT |
| `set-blocking` | 2.0.0 | ISC |
| `set-cookie-parser` | 2.7.3 | MIT |
| `set-function-length` | 1.2.2 | MIT |
| `set-function-name` | 2.0.2 | MIT |
| `set-proto` | 1.0.0 | MIT |
| `setprototypeof` | 1.2.0 | ISC |
| `shebang-command` | 2.0.0 | MIT |
| `shebang-regex` | 3.0.0 | MIT |
| `side-channel` | 1.1.1 | MIT |
| `side-channel-list` | 1.0.1 | MIT |
| `side-channel-map` | 1.0.1 | MIT |
| `side-channel-weakmap` | 1.0.2 | MIT |
| `siginfo` | 2.0.0 | ISC |
| `signal-exit` | 3.0.7, 4.1.0 | ISC |
| `skin-tone` | 2.0.0 | MIT |
| `smob` | 1.6.2 | MIT |
| `source-map` | 0.6.1, 0.8.0 | BSD-3-Clause |
| `source-map-js` | 1.2.4 | BSD-3-Clause |
| `source-map-support` | 0.5.21 | MIT |
| `split2` | 4.2.0 | ISC |
| `sprintf-js` | 1.0.3 | BSD-3-Clause |
| `sql-formatter` | 15.9.1 | MIT |
| `stack-trace` | 0.0.10 | MIT |
| `stackback` | 0.0.2 | MIT |
| `statuses` | 1.5.0, 2.0.2 | MIT |
| `std-env` | 4.3.0 | MIT |
| `stop-iteration-iterator` | 1.1.0 | MIT |
| `stream-chain` | 4.4.2 | BSD-3-Clause |
| `stream-events` | 1.0.5 | MIT |
| `stream-json` | 3.9.0 | BSD-3-Clause |
| `stream-shift` | 1.0.3 | MIT |
| `streamx` | 2.28.1 | MIT |
| `string-width` | 4.2.3, 5.1.2 | MIT |
| `string-width-cjs (npm alias for string-width)` | 4.2.3 | MIT |
| `string.prototype.includes` | 2.0.1 | MIT |
| `string.prototype.matchall` | 4.1.0 | MIT |
| `string.prototype.trim` | 1.2.11 | MIT |
| `string.prototype.trimend` | 1.0.10 | MIT |
| `string.prototype.trimstart` | 1.0.8 | MIT |
| `string_decoder` | 1.1.1, 1.3.0 | MIT |
| `stringify-object` | 3.3.0 | BSD-2-Clause |
| `strip-ansi` | 6.0.1, 7.2.0 | MIT |
| `strip-ansi-cjs (npm alias for strip-ansi)` | 6.0.1 | MIT |
| `strip-comments` | 2.0.1 | MIT |
| `strip-indent` | 3.0.0 | MIT |
| `strip-json-comments` | 2.0.1, 3.1.1 | MIT |
| `stubs` | 3.0.0 | MIT |
| `superstatic` | 10.0.0 | MIT |
| `supports-color` | 7.2.0 | MIT |
| `supports-hyperlinks` | 3.2.0 | MIT |
| `supports-preserve-symlinks-flag` | 1.0.0 | MIT |
| `symbol-tree` | 3.2.4 | MIT |
| `tar` | 7.5.23 | BlueOak-1.0.0 |
| `tar-stream` | 3.2.2 | MIT |
| `tcp-port-used` | 1.0.3 | MIT |
| `teeny-request` | 10.1.4 | Apache-2.0 |
| `teex` | 1.0.1 | MIT |
| `temp-dir` | 2.0.0 | MIT |
| `tempy` | 0.6.0 | MIT |
| `terser` | 5.51.2 | BSD-2-Clause |
| `text-decoder` | 1.2.7 | Apache-2.0 |
| `text-hex` | 1.0.0 | MIT |
| `thenify` | 3.3.1 | MIT |
| `thenify-all` | 1.6.0 | MIT |
| `tinybench` | 2.9.0 | MIT |
| `tinyexec` | 1.3.1 | MIT |
| `tinyglobby` | 0.2.17 | MIT |
| `tinyrainbow` | 3.2.0 | MIT |
| `tldts` | 6.1.86 | MIT |
| `tldts-core` | 6.1.86 | MIT |
| `tmp` | 0.2.7 | MIT |
| `toidentifier` | 1.0.1 | MIT |
| `tough-cookie` | 5.1.2 | BSD-3-Clause |
| `toxic` | 1.0.1 | MIT |
| `tr46` | 0.0.3, 5.1.1 | MIT |
| `triple-beam` | 1.4.1 | MIT |
| `ts-api-utils` | 2.5.0 | MIT |
| `tslib` | 2.4.0, 2.9.1 | 0BSD |
| `tsscmp` | 1.0.6 | MIT |
| `type-check` | 0.4.0 | MIT |
| `type-fest` | 0.16.0, 0.20.2 | (MIT OR CC0-1.0) |
| `type-is` | 1.6.18, 2.1.0 | MIT |
| `typed-array-buffer` | 1.0.3 | MIT |
| `typed-array-byte-length` | 1.0.3 | MIT |
| `typed-array-byte-offset` | 1.0.5 | MIT |
| `typed-array-length` | 1.0.8 | MIT |
| `typedarray-to-buffer` | 3.1.5 | MIT |
| `unbox-primitive` | 1.1.0 | MIT |
| `undici` | 6.29.1, 8.12.4 | MIT |
| `undici-types` | 7.24.6 | MIT |
| `unicode-canonical-property-names-ecmascript` | 2.0.1 | MIT |
| `unicode-emoji-modifier-base` | 1.0.0 | MIT |
| `unicode-match-property-ecmascript` | 2.0.0 | MIT |
| `unicode-match-property-value-ecmascript` | 2.2.1 | MIT |
| `unicode-property-aliases-ecmascript` | 2.2.0 | MIT |
| `unique-string` | 2.0.0 | MIT |
| `universalify` | 2.0.1 | MIT |
| `unpipe` | 1.0.0 | MIT |
| `upath` | 1.2.0 | MIT |
| `update-browserslist-db` | 1.4.0 | MIT |
| `update-notifier-cjs` | 5.1.7 | BSD-2-Clause |
| `uri-js` | 4.4.1 | BSD-2-Clause |
| `url-join` | 0.0.1 | MIT |
| `url-template` | 2.0.8 | BSD-3-Clause |
| `util-deprecate` | 1.0.2 | MIT |
| `utils-merge` | 1.0.1 | MIT |
| `uuid` | 9.0.1 | MIT |
| `valid-url` | 1.0.9 | MIT |
| `vary` | 1.1.2 | MIT |
| `w3c-xmlserializer` | 5.0.0 | MIT |
| `wcwidth` | 1.0.1 | MIT |
| `web-streams-polyfill` | 3.3.3 | MIT |
| `web-vitals` | 4.2.4, 6.2.3 | Apache-2.0 |
| `webidl-conversions` | 3.0.1, 7.0.0 | BSD-2-Clause |
| `websocket-driver` | 0.8.0 | Apache-2.0 |
| `websocket-extensions` | 0.2.0 | Apache-2.0 |
| `whatwg-encoding` | 3.1.1 | MIT |
| `whatwg-fetch` | 3.6.20 | MIT |
| `whatwg-mimetype` | 4.0.0 | MIT |
| `whatwg-url` | 14.2.0, 5.0.0 | MIT |
| `which` | 2.0.2, 7.0.0 | ISC |
| `which-boxed-primitive` | 1.1.1 | MIT |
| `which-builtin-type` | 1.2.1 | MIT |
| `which-collection` | 1.0.2 | MIT |
| `which-module` | 2.0.1 | ISC |
| `which-typed-array` | 1.1.24 | MIT |
| `why-is-node-running` | 2.3.0 | MIT |
| `widest-line` | 3.1.0 | MIT |
| `winston` | 3.19.0 | MIT |
| `winston-transport` | 4.9.0 | MIT |
| `word-wrap` | 1.2.5 | MIT |
| `workbox-background-sync` | 7.4.1 | MIT |
| `workbox-broadcast-update` | 7.4.1 | MIT |
| `workbox-build` | 7.4.1 | MIT |
| `workbox-cacheable-response` | 7.4.1 | MIT |
| `workbox-core` | 7.4.1 | MIT |
| `workbox-expiration` | 7.4.1 | MIT |
| `workbox-google-analytics` | 7.4.1 | MIT |
| `workbox-navigation-preload` | 7.4.1 | MIT |
| `workbox-precaching` | 7.4.1 | MIT |
| `workbox-range-requests` | 7.4.1 | MIT |
| `workbox-recipes` | 7.4.1 | MIT |
| `workbox-routing` | 7.4.1 | MIT |
| `workbox-strategies` | 7.4.1 | MIT |
| `workbox-streams` | 7.4.1 | MIT |
| `workbox-sw` | 7.4.1 | MIT |
| `workbox-window` | 7.4.1 | MIT |
| `wrap-ansi` | 6.2.0, 7.0.0, 8.1.0 | MIT |
| `wrap-ansi-cjs (npm alias for wrap-ansi)` | 7.0.0 | MIT |
| `wrappy` | 1.0.2 | ISC |
| `write-file-atomic` | 3.0.3 | ISC |
| `ws` | 8.23.0 | MIT |
| `xdg-basedir` | 4.0.0 | MIT |
| `xml-name-validator` | 5.0.0 | Apache-2.0 |
| `xmlchars` | 2.2.0 | MIT |
| `xtend` | 4.0.2 | MIT |
| `y18n` | 4.0.3, 5.0.8 | ISC |
| `yallist` | 5.0.0 | BlueOak-1.0.0 |
| `yallist` | 3.1.1 | ISC |
| `yaml` | 2.9.1 | ISC |
| `yargs` | 15.4.1, 16.2.2, 17.7.3 | MIT |
| `yargs-parser` | 18.1.3, 20.2.9, 21.1.1 | ISC |
| `yocto-queue` | 0.1.0 | MIT |
| `yoctocolors-cjs` | 2.1.3 | MIT |
| `zip-stream` | 6.0.1 | MIT |
| `zod-to-json-schema` | 3.25.2 | ISC |
| `zod-validation-error` | 4.0.2 | MIT |

## Additional Next.js dependencies

| Package | Locked version | Licence |
| --- | --- | --- |
| `@emnapi/runtime` | 1.11.3 | MIT |
| `@img/colour` | 1.1.0 | MIT |
| `@img/sharp-darwin-arm64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-darwin-x64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-freebsd-wasm32` | 0.35.5 | Apache-2.0 |
| `@img/sharp-libvips-darwin-arm64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-darwin-x64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-arm64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-arm` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-ppc64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-riscv64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-s390x` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-x64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linuxmusl-arm64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linuxmusl-x64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-linux-arm64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linux-arm` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linux-ppc64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linux-riscv64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linux-s390x` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linux-x64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linuxmusl-arm64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linuxmusl-x64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-wasm32` | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later AND MIT |
| `@img/sharp-webcontainers-wasm32` | 0.35.5 | Apache-2.0 |
| `@img/sharp-win32-arm64` | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later |
| `@img/sharp-win32-ia32` | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later |
| `@img/sharp-win32-x64` | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later |
| `@next/env` | 16.4.6 | MIT |
| `@next/swc-darwin-arm64` | 16.4.6 | MIT |
| `@next/swc-darwin-x64` | 16.4.6 | MIT |
| `@next/swc-linux-arm64-gnu` | 16.4.6 | MIT |
| `@next/swc-linux-arm64-musl` | 16.4.6 | MIT |
| `@next/swc-linux-x64-gnu` | 16.4.6 | MIT |
| `@next/swc-linux-x64-musl` | 16.4.6 | MIT |
| `@next/swc-win32-arm64-msvc` | 16.4.6 | MIT |
| `@next/swc-win32-x64-msvc` | 16.4.6 | MIT |
| `@swc/helpers` | 0.5.23 | Apache-2.0 |
| `client-only` | 0.0.1 | MIT |
| `detect-libc` | 2.1.2 | Apache-2.0 |
| `pglite-2` | 0.2.17 | Apache-2.0 |
| `sharp` | 0.35.5 | Apache-2.0 |
| `string-width-cjs` | 4.2.3 | MIT |
| `strip-ansi-cjs` | 6.0.1 | MIT |
| `styled-jsx` | 5.1.6 | MIT |
| `wrap-ansi-cjs` | 7.0.0 | MIT |
