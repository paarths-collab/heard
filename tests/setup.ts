import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";

// Node 24's experimental global localStorage hides jsdom's and is unusable
// without a file. Give browser-like tests a plain in-memory Storage instead.
if (typeof window !== "undefined" && !window.localStorage) {
  const items = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return items.size;
    },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, String(value)),
    removeItem: (key) => void items.delete(key),
    clear: () => items.clear(),
  };
  Object.defineProperty(window, "localStorage", { configurable: true, value: storage });
}

// Screens open as for a returning visitor; the welcome test clears this itself.
beforeEach(() => {
  if (typeof window !== "undefined") window.localStorage.setItem("heard:welcomed:v1", "1");
});
afterEach(cleanup);
