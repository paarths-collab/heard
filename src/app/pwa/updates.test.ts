import { afterEach, describe, expect, it, vi } from "vitest";
import { watchUpdates } from "./updates";

function worker(state: ServiceWorkerState) {
  return Object.assign(new EventTarget(), { state, postMessage: vi.fn() });
}

type Worker = ReturnType<typeof worker>;
const stops: (() => void)[] = [];
afterEach(() => stops.splice(0).forEach((stop) => stop()));

async function tab(active: Worker | null, waiting: Worker | null = null) {
  const registration = Object.assign(new EventTarget(), {
    active,
    waiting,
    installing: null as Worker | null,
  });
  const workers = Object.assign(new EventTarget(), {
    controller: active,
    register: vi.fn().mockResolvedValue(registration),
  });
  const show = vi.fn<(apply: (() => void) | null) => void>();
  const reload = vi.fn();
  stops.push(
    watchUpdates(workers as unknown as ServiceWorkerContainer, show, reload),
  );
  await Promise.resolve();
  function takeControl(next: Worker) {
    registration.waiting = null;
    registration.active = workers.controller = next;
    workers.dispatchEvent(new Event("controllerchange"));
  }
  return { show, reload, registration, takeControl };
}

describe("service worker updates", () => {
  it("leaves the first install silent, including when it claims the open tab", async () => {
    const first = worker("installed");
    const { show, reload, takeControl } = await tab(null, first);
    takeControl(first);
    expect(show.mock.calls.every(([apply]) => apply === null)).toBe(true);
    expect(first.postMessage).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("offers a newly installed version and reloads only the tab that selected it", async () => {
    const old = worker("activated");
    const next = worker("installing");
    const selecting = await tab(old);
    selecting.registration.installing = next;
    selecting.registration.dispatchEvent(new Event("updatefound"));
    expect(selecting.show).toHaveBeenLastCalledWith(null);
    selecting.registration.waiting = next;
    next.state = "installed";
    next.dispatchEvent(new Event("statechange"));

    // The other tab opens while the update is already waiting.
    const conversation = await tab(old, next);
    expect(conversation.show).toHaveBeenLastCalledWith(expect.any(Function));
    expect(next.postMessage).not.toHaveBeenCalled();
    const apply = selecting.show.mock.lastCall?.[0];
    expect(apply).toBeTypeOf("function");
    apply?.();
    expect(next.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
    expect(selecting.reload).not.toHaveBeenCalled();
    conversation.takeControl(next);
    selecting.takeControl(next);
    expect(conversation.reload).not.toHaveBeenCalled();
    expect(conversation.show).toHaveBeenLastCalledWith(null);
    expect(selecting.reload).toHaveBeenCalledTimes(1);
  });
});
