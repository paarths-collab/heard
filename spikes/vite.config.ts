// Dev server for the spike page: npx vite --config spikes/vite.config.ts
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const spikes = fileURLToPath(new URL(".", import.meta.url));
const repo = fileURLToPath(new URL("..", import.meta.url));

export default defineConfig({
  root: spikes,
  envDir: repo,
  server: { port: 5174, fs: { allow: [repo] } },
});
