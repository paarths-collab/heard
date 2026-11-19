import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import App from "../src/app/App";
import { ServicesProvider } from "../src/app/services/ServicesProvider";

it.each([
  ["/setup", "Setup"],
  ["/", "Home"],
  ["/keyboard", "Keyboard"],
  ["/phrases", "Phrase Library"],
  ["/caregiver", "Caregiver"],
  ["/settings", "Settings"],
  ["/ai", "AI Dashboard"],
  ["/pair", "Pair"],
  ["/calibrate/head", "Calibrate"],
])("renders the placeholder for %s", (path, heading) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <ServicesProvider>
        <App />
      </ServicesProvider>
    </MemoryRouter>,
  );

  expect(
    screen.getByRole("heading", { level: 1, name: heading }),
  ).toBeVisible();
});
