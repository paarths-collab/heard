import type { Services } from "../../contracts";

/** Keep the draft and its effort across routes for the lifetime of this app provider. */
class KeyboardSession {
  private state = { text: "", speaking: false, status: "", historyRevision: 0 };
  private listeners = new Set<() => void>();
  selections = 0;

  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private update(patch: Partial<typeof this.state>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  compose(text: string) {
    this.update({ text, status: "" });
  }

  async speak(
    { events, selectedResponses }: Services,
    play: (text: string) => Promise<boolean>,
    learn: boolean,
    question?: string,
  ) {
    const text = this.state.text.trim();
    if (!text || this.state.speaking) return;
    const selections = this.selections;
    this.update({ speaking: true, status: "Speaking…" });
    if (!(await play(text))) {
      this.update({
        speaking: false,
        status: "Speech unavailable. Select Speak to retry.",
      });
      return;
    }

    // Editing may have continued during playback. Those selections belong to the next message.
    this.selections -= selections;
    events.emit({ type: "message-completed", selections });
    try {
      if (learn) await selectedResponses.record(text, question);
      this.update({
        status: "",
        historyRevision: this.state.historyRevision + 1,
      });
    } catch {
      this.update({
        status: "Message spoken. Local history could not be saved.",
      });
    } finally {
      this.update({ speaking: false });
    }
  }
}

const sessions = new WeakMap<Services, KeyboardSession>();
export function keyboardSession(services: Services) {
  let session = sessions.get(services);
  if (!session) {
    session = new KeyboardSession();
    sessions.set(services, session);
  }
  return session;
}
