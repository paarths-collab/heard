import { useEffect, useState } from "react";
import App from "../App";
import { watchUpdates } from "./updates";
import { AppUpdateContext } from "./UpdateContext";

export default function OfflineApp() {
  const [apply, setApply] = useState<(() => void) | null>(null);
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      return watchUpdates(
        navigator.serviceWorker,
        (next) => setApply(() => next),
        () => window.location.reload(),
      );
    }
  }, []);
  return (
    <AppUpdateContext.Provider value={apply}>
      <App />
    </AppUpdateContext.Provider>
  );
}
