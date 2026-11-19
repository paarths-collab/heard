import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

const icons = [192, 512].map((size) => ({
  src: `icons/icon-${size}.png`,
  sizes: `${size}x${size}`,
  type: "image/png",
}));

export default defineConfig({
  plugins: [
    react(),
    {
      name: "offline-app",
      apply: "build",
      // Keep the usual router, service provider and input adapters around the update UI.
      config: () => ({
        resolve: {
          alias: [
            {
              find: /^\.\/app\/App$/,
              replacement: fileURLToPath(
                new URL("./src/app/pwa/OfflineApp.tsx", import.meta.url),
              ),
            },
          ],
        },
      }),
      async buildStart() {
        for (const icon of icons) {
          this.emitFile({
            type: "asset",
            fileName: icon.src,
            source: readFileSync(
              new URL(`./src/app/pwa/${icon.src}`, import.meta.url),
            ),
          });
        }
        // Give the optional gaze adapter a precached module without starting it on Home.
        const webgazer = await this.resolve("webgazer");
        if (!webgazer) this.error("The offline build requires WebGazer.");
        this.emitFile({
          type: "chunk",
          id: webgazer.id,
          name: "webgazer",
          preserveSignature: "strict",
        });
      },
    },
    VitePWA({
      strategies: "generateSW",
      injectRegister: false,
      registerType: "prompt",
      manifest: {
        name: "[PRODUCT_NAME]",
        short_name: "[PRODUCT_NAME]",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#101418",
        theme_color: "#101418",
        icons,
      },
      workbox: {
        globPatterns: [
          "index.html",
          "assets/**/*.{js,mjs,css}",
          "**/*.{woff,woff2,ttf,otf,ico,png,svg}",
          "mediapipe/**/*.{js,wasm,task,data,binarypb}",
        ],
        // Each Tasks Vision WASM binary is about 14 MiB.
        maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
        navigateFallback: "/index.html",
        // Limit the shell to app screens. Firebase Hosting owns /__/auth and /__/firebase.
        navigateFallbackAllowlist: [
          /^\/(?:setup|keyboard|phrases|caregiver|settings|ai|pair|calibrate\/[^/?]+)?\/?(?:\?.*)?$/,
        ],
        runtimeCaching: [],
        skipWaiting: false,
        clientsClaim: true,
      },
    }),
  ],
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
  },
});
