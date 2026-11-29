import { writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { generateSW } from "workbox-build";

const { count, size, warnings } = await generateSW({
  globDirectory: "out",
  globPatterns: [
    "**/*.html", "_next/static/**/*.{js,css}",
    "**/*.{woff,woff2,ttf,otf,ico,png,svg,webmanifest}",
    "mediapipe/**/*.{js,wasm,task,data,binarypb}",
    "firmware/*.hex",
  ],
  maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
  swDest: "out/sw.js",
  navigateFallback: "/index.html",
  navigateFallbackAllowlist: [
    /^\/(?:setup|keyboard|phrases|caregiver|settings|ai|pair|gaze-lab|hardware-lab|calibrate\/[^/?]+)?\/?(?:\?.*)?$/,
  ],
  // The on-device memory runtime (about 27 MB) is cached on first use rather
  // than at install, so the app stays quick to install. Its model is cached by
  // Transformers.js itself.
  runtimeCaching: [
    {
      urlPattern: /\/ort\/ort-wasm[^/]*\.(?:wasm|mjs)$/,
      handler: "CacheFirst",
      options: { cacheName: "on-device-memory-runtime", expiration: { maxEntries: 4 } },
    },
  ],
  skipWaiting: false,
  clientsClaim: true,
});
for (const warning of warnings) console.warn(warning);
console.log(`Offline build cached ${count} files (${Math.round(size / 1024 / 1024)} MiB).`);

// The local preview swaps generations only after HTML, assets and the worker exist.
await writeFile("out/.preview-ready",randomUUID());
