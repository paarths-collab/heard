import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect } from "vitest";
import {
  FakeAIService,
  FakeSpeechService,
  InMemoryConversationStore,
  InMemoryEvaluationRepo,
  InMemoryHelpAlerts,
  InMemoryPhraseRepo,
  InMemoryPreferencesRepo,
  InMemorySelectedResponsesRepo,
  SimpleEventBus,
} from "../../contracts/fakes";
import { SelectionController } from "../../accessibility/controller/SelectionController";
import type { LocalPreferences, NewPhrase } from "../../contracts";
import App from "../App";
import { ServicesProvider } from "../services/ServicesProvider";

export async function renderScreen(
  path: string,
  prefs: Partial<LocalPreferences> = {},
  seed?: NewPhrase[],
) {
  const services = {
    selection: new SelectionController(),
    speech: new FakeSpeechService(),
    phrases: new InMemoryPhraseRepo(seed),
    preferences: new InMemoryPreferencesRepo(prefs),
    selectedResponses: new InMemorySelectedResponsesRepo(),
    events: new SimpleEventBus(),
    evaluation: new InMemoryEvaluationRepo(),
    ai: new FakeAIService(),
    alerts: new InMemoryHelpAlerts(),
    conversation: new InMemoryConversationStore(),
  };
  services.selection.setCooldownMs(0);
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <ServicesProvider services={services}>
        <App />
      </ServicesProvider>
    </MemoryRouter>,
  );
  await act(async () => {});
  function gazeAt(label: string) {
    const targets = services.selection.getTargets();
    expect(targets.length).toBeLessThanOrEqual(4);
    expect(screen.getAllByRole("button")).toHaveLength(targets.length);
    const target = targets.find((item) => item.label === label);
    if (!target) throw new Error("Missing gaze target " + label);
    act(() => {
      services.selection.focus(target.id);
      expect(services.selection.confirm("gaze")).toBe(true);
    });
  }
  return { ...services, view, gazeAt };
}
