import { render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { expect, it } from "vitest";
import {
  createDefaultServices,
  ServicesProvider,
} from "../../app/services/ServicesProvider";
import { InMemoryEvaluationRepo, SimpleEventBus } from "../../contracts/fakes";

it("records events emitted by the app's default bus", async () => {
  const { events, evaluation } = createDefaultServices();
  await evaluation.clear();
  events.emit({ type: "selection", method: "head" });
  expect(await evaluation.list()).toEqual([
    { type: "selection", method: "head", at: expect.any(Number) },
  ]);
});

it("shows the memory warning and subscribes to supplied services for the mount's lifetime", async () => {
  const events = new SimpleEventBus();
  const evaluation = new InMemoryEvaluationRepo();
  const view = render(
    <StrictMode>
      <ServicesProvider services={{ events, evaluation }} />
    </StrictMode>,
  );
  expect(await screen.findByRole("status")).toHaveTextContent(
    /lost when this page reloads/,
  );
  events.emit({ type: "selection", method: "pointer" });
  view.unmount();
  events.emit({ type: "selection", method: "pointer" });
  expect(await evaluation.list()).toHaveLength(1);
});

it("records once when a caller supplies default services to the provider", async () => {
  const services = createDefaultServices();
  await services.evaluation.clear();
  render(
    <StrictMode>
      <ServicesProvider services={services} />
    </StrictMode>,
  );
  await screen.findByRole("status");
  services.events.emit({ type: "selection", method: "switch" });
  expect(await services.evaluation.list()).toHaveLength(1);
});
