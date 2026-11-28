import { useLayoutEffect, useRef, useState } from "react";
import { SelectableTile } from "../../../accessibility/components";
import { useServices } from "../../services/ServicesProvider";
import styles from "../../layout/communication.module.css";

interface Props {
  sectionId: string;
  compact?: boolean;
  onClose(): void;
}

export function CloudConsentDialog({ sectionId, compact, onClose }: Props) {
  const { preferences } = useServices();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    dialog.current?.focus();
    return () => {
      mounted.current = false;
    };
  }, []);

  async function confirm() {
    if (saving) return;
    setSaving(true);
    setFailed(false);
    try {
      const { consent } = await preferences.get();
      await preferences.update({
        privacyMode: "smartHybrid",
        consent: { ...consent, cloudText: true },
      });
      if (mounted.current) onClose();
    } catch {
      if (mounted.current) {
        setFailed(true);
        setSaving(false);
      }
    }
  }

  return (
    <div
      ref={dialog}
      tabIndex={-1}
      role="dialog"
      aria-labelledby="cloud-consent-title"
      aria-describedby="cloud-consent-text"
    >
      <h3 id="cloud-consent-title">Allow cloud text predictions?</h3>
      <p id="cloud-consent-text">
        Smart Hybrid tries on-device AI first. For cloud predictions, the app
        may send your configured name, the question, the part of the day
        (such as evening), up to three recent utterances, up to five relevant
        approved phrases, and up to three previously selected replies to
        Google’s AI service. Microphone uploads
        have a separate consent setting.
      </p>
      {failed && (
        <p role="alert">Could not save your choice. Please try again.</p>
      )}
      <div className={compact ? styles.quadrants : styles.grid}>
        <SelectableTile
          id={sectionId + "/cancel"}
          sectionId={sectionId}
          label="Cancel"
          disabled={saving}
          onActivate={onClose}
        />
        <SelectableTile
          id={sectionId + "/confirm"}
          sectionId={sectionId}
          label="Allow cloud text predictions"
          disabled={saving}
          onActivate={confirm}
        />
      </div>
    </div>
  );
}
