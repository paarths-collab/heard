import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    // Full-screen component tests exceed the 5 s default when the whole suite runs in parallel.
    testTimeout: 30_000,
    exclude: ["node_modules/**", ".next/**", "out/**", "dist/**"],
  },
});
