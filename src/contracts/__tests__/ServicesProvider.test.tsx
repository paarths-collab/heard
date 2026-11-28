import { render, renderHook, screen } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { expect, it, vi } from "vitest";
import {
  ServicesProvider,
  useServices,
} from "../../app/services/ServicesProvider";
import { FakeAIService } from "../fakes";

it("provides fake services with no Firebase config", async () => {
  const { result } = renderHook(() => useServices(), {
    wrapper: ServicesProvider,
  });
  const services = result.current;
  expect(Object.keys(services).sort()).toEqual([
    "ai",
    "alerts",
    "conversation",
    "evaluation",
    "events",
    "phrases",
    "preferences",
    "selectedResponses",
    "selection",
    "speech",
  ]);
  expect((await services.preferences.get()).privacyMode).toBe("private");
});

it("accepts overrides", () => {
  const ai = new FakeAIService({ failWith: "network" });
  const wrapper = ({ children }: PropsWithChildren) => (
    <ServicesProvider services={{ ai }}>{children}</ServicesProvider>
  );
  const { result } = renderHook(() => useServices(), { wrapper });
  expect(result.current.ai).toBe(ai);
});

it("lets a screen read phrases from the provider", () => {
  function Screen() {
    const { phrases } = useServices();
    let first = "";
    phrases.subscribe((list) => (first = list[0]?.text ?? ""))();
    return <p>{first}</p>;
  }
  render(
    <ServicesProvider>
      <Screen />
    </ServicesProvider>,
  );
  expect(screen.getByText("I want to go to the washroom.")).toBeVisible();
});

it("throws outside the provider", () => {
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const onWindowError = (event: ErrorEvent) => event.preventDefault();
  window.addEventListener("error", onWindowError);
  try {
    expect(() => renderHook(() => useServices())).toThrow(/ServicesProvider/);
  } finally {
    window.removeEventListener("error", onWindowError);
    consoleError.mockRestore();
  }
});
