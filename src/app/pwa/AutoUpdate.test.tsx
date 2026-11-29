import { act, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SelectionController } from "../../accessibility/controller/SelectionController";
import { FakeSpeechService, InMemoryConversationStore, InMemoryPreferencesRepo } from "../../contracts/fakes";
import { ServicesProvider } from "../services/ServicesProvider";
import { AutoUpdate, IDLE_FOR_MS } from "./AutoUpdate";
import { AppUpdateContext } from "./UpdateContext";

afterEach(() => vi.useRealTimers());

function mount() {
  const apply = vi.fn();
  const services = {
    speech: new FakeSpeechService(),
    conversation: new InMemoryConversationStore(),
    preferences: new InMemoryPreferencesRepo(),
    selection: new SelectionController(),
  };
  render(
    <ServicesProvider services={services}>
      <AppUpdateContext.Provider value={apply}>
        <AutoUpdate />
      </AppUpdateContext.Provider>
    </ServicesProvider>,
  );
  return { apply, ...services };
}

it("installs a waiting update once the app has been idle for a few seconds", async () => {
  vi.useFakeTimers();
  const { apply } = mount();
  await act(() => vi.advanceTimersByTimeAsync(IDLE_FOR_MS - 1000));
  expect(apply).not.toHaveBeenCalled();
  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(apply).toHaveBeenCalledOnce();
});

it("waits while a question is open in the conversation", async () => {
  vi.useFakeTimers();
  const { apply, conversation } = mount();
  act(() => conversation.addUtterance("Would you like tea?", true));
  await act(() => vi.advanceTimersByTimeAsync(IDLE_FOR_MS * 3));
  expect(apply).not.toHaveBeenCalled();
  act(() => conversation.clear());
  await act(() => vi.advanceTimersByTimeAsync(IDLE_FOR_MS + 1000));
  expect(apply).toHaveBeenCalledOnce();
});

it("waits while someone is typing or a form has unsaved edits", async () => {
  vi.useFakeTimers();
  const { apply } = mount();
  const field = document.body.appendChild(document.createElement("input"));
  field.focus();
  await act(() => vi.advanceTimersByTimeAsync(IDLE_FOR_MS * 3));
  expect(apply).not.toHaveBeenCalled();
  field.blur();
  const form = document.body.appendChild(document.createElement("form"));
  form.dataset.unsaved = "true";
  await act(() => vi.advanceTimersByTimeAsync(IDLE_FOR_MS * 3));
  expect(apply).not.toHaveBeenCalled();
  form.dataset.unsaved = "false";
  await act(() => vi.advanceTimersByTimeAsync(IDLE_FOR_MS + 1000));
  expect(apply).toHaveBeenCalledOnce();
  field.remove();
  form.remove();
});
