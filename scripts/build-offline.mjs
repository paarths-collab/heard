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
  // Next uses percent-encoded brackets when it requests catch-all route chunks.
  // Use the same URL in the precache so the startup chunk can load offline.
  manifestTransforms: [
    async (entries) => ({
      manifest: entries.map((entry) => ({
        ...entry,
        url: entry.url.replaceAll("[", "%5B").replaceAll("]", "%5D"),
      })),
      warnings: [],
    }),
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
