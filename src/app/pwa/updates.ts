/** Only the tab that selected the waiting version may reload when it takes control. */
export function watchUpdates(
  workers: ServiceWorkerContainer,
  showUpdate: (apply: (() => void) | null) => void,
  reload: () => void,
) {
  let registration: ServiceWorkerRegistration | undefined;
  let installing: ServiceWorker | null = null;
  let requested: ServiceWorker | null = null;
  let stopped = false;

  function refresh() {
    const waiting = registration?.waiting;
    if (!registration?.active || !waiting || waiting.state !== "installed") {
      showUpdate(null);
      return;
    }
    showUpdate(() => {
      if (registration?.waiting !== waiting || requested === waiting) return;
      requested = waiting;
      waiting.postMessage({ type: "SKIP_WAITING" });
    });
  }

  function observeInstall() {
    installing?.removeEventListener("statechange", refresh);
    installing = registration?.installing ?? null;
    installing?.addEventListener("statechange", refresh);
    refresh();
  }

  function controlled() {
    if (requested && workers.controller === requested) {
      requested = null;
      reload();
    } else {
      refresh();
    }
  }

  function checkWhenVisible() {
    if (document.visibilityState === "visible" && navigator.onLine) {
      void registration?.update().catch(() => {
        // Keep the installed version if the update server is unreachable.
      });
    }
  }

  workers.addEventListener("controllerchange", controlled);
  document.addEventListener("visibilitychange", checkWhenVisible);
  void workers
    .register("/sw.js")
    .then((result) => {
      if (stopped) return;
      registration = result;
      registration.addEventListener("updatefound", observeInstall);
      observeInstall();
    })
    .catch((error: unknown) => {
      console.warn("Offline installation failed", error);
    });

  return () => {
    stopped = true;
    workers.removeEventListener("controllerchange", controlled);
    document.removeEventListener("visibilitychange", checkWhenVisible);
    registration?.removeEventListener("updatefound", observeInstall);
    installing?.removeEventListener("statechange", refresh);
  };
}
