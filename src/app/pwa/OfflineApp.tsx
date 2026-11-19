import { useEffect, useState } from "react";
import { useMatch } from "react-router-dom";
import App from "../App";
import { SelectableTile, useSection } from "../../accessibility/components";
import { useInputMethod } from "../layout/useInputMethod";
import { watchUpdates } from "./updates";
import styles from "./update.module.css";

function UpdateControl({ apply }: { apply: () => void }) {
  const id = "app-update";
  const { focused } = useSection({ id, label: "Application update" });
  return (
    <section
      id={id}
      className={styles.control}
      data-focused={focused}
      aria-label="Application update"
    >
      <SelectableTile
        id="apply-update"
        sectionId={id}
        label="Update available. Reload now"
        onActivate={apply}
      >
        Update available
        <br />
        Reload now
      </SelectableTile>
    </section>
  );
}

export default function OfflineApp() {
  const settings = useMatch("/settings");
  const method = useInputMethod();
  const [apply, setApply] = useState<(() => void) | null>(null);
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      return watchUpdates(
        navigator.serviceWorker,
        (next) => setApply(() => next),
        () => window.location.reload(),
      );
    }
  }, []);

  return (
    <>
      <App />
      {apply &&
        method &&
        (method !== "gaze" || settings ? (
          <UpdateControl apply={apply} />
        ) : (
          <p role="status" className={styles.notice}>
            Update available in Settings
          </p>
        ))}
    </>
  );
}
