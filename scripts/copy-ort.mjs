// Serve the ONNX runtime used by on-device memory matching from this site,
// so it works offline and never loads code from a third-party CDN.
import { copyFile, mkdir } from "node:fs/promises";

const from = "node_modules/onnxruntime-web/dist";
const to = "public/ort";
await mkdir(to, { recursive: true });
for (const file of ["ort-wasm-simd-threaded.asyncify.wasm", "ort-wasm-simd-threaded.asyncify.mjs"])
  await copyFile(`${from}/${file}`, `${to}/${file}`);
