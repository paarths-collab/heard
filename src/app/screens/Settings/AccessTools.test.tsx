import { act, fireEvent, screen } from "@testing-library/react";
import { flushSync } from "react-dom";
import { expect, it } from "vitest";
import { renderScreen } from "../../layout/testScreen";
import { detectPlatform } from "./AccessTools";

// Panels show at most four targets; page with "More options" to reach the rest.
async function choose(name: string) {
  await act(async () => {
    for (let page = 0; page < 6 && !screen.queryByRole("button", { name }); page++) {
      const more = screen.queryByRole("button", { name: "More options" });
      if (!more) break;
      flushSync(() => fireEvent.click(more));
    }
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

it("recognises common devices from the browser's report", () => {
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/139.0 Safari/537.36";
  expect(detectPlatform(mac, 0)).toBe("mac");
  expect(detectPlatform(mac, 5)).toBe("ipad");
  expect(detectPlatform("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/139.0", 0)).toBe("windows");
  expect(detectPlatform("Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/139.0", 0)).toBe("chromeos");
  expect(detectPlatform("Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/139.0", 5)).toBe("android");
  expect(detectPlatform("Mozilla/5.0 (X11; Linux x86_64) Chrome/139.0", 0)).toBe("linux");
});

it("shows free tools for another device, sets the matching input method, and tests the pointer silently", async () => {
  const { preferences, selection, speech } = await renderScreen("/settings?section=Free+access+tools");
  expect(screen.getByRole("heading", { name: "Free access tools" })).toBeVisible();
  expect(selection.getTargets().length).toBeLessThanOrEqual(4);

  await choose("Other devices");
  await choose("Android");
  expect(screen.getByText(/Camera Switches \(built in\)/)).toBeVisible();
  await choose("Use Switch scanning");
  expect((await preferences.get()).inputMethod).toBe("switch");

  await choose("Test your pointer");
  await choose("Hold here to test");
  expect(screen.getByRole("button", { name: "Selected. It works" })).toBeVisible();
  expect(speech.spoken).toEqual([]);
});
