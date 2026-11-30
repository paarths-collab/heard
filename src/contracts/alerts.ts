/**
 * Help alert raised when the communicator selects a help phrase.
 * Holds only state and time: never phrase text, audio or transcripts.
 */
export interface HelpAlert {
  status: "active" | "acknowledged";
  raisedAt: number;
  acknowledgedAt?: number;
  /**
   * `true` while the change has not reached the server, for example offline.
   * Family devices see it only after it syncs.
   */
  pending: boolean;
  /** `true` when no family connection exists, so only this device knows. */
  localOnly?: boolean;
}

/** Help alerts for the signed-in communicator and for profiles a caregiver manages. */
export interface HelpAlertService {
  /** Raise or re-raise the communicator's own alert. Works offline; syncs later. */
  raise(): Promise<void>;
  /** Watch the communicator's own alert. `null` when none has been raised. */
  watch(listener: (alert: HelpAlert | null) => void): () => void;
  /** Watch the alert of a profile this caregiver manages. */
  watchProfile(
    profileId: string,
    listener: (alert: HelpAlert | null) => void,
    onError?: (error: Error) => void,
  ): () => void;
  /** Tell the communicator someone is responding to the displayed alert. */
  acknowledge(profileId: string, raisedAt: number): Promise<void>;
  /** The communicator cancels their own alert, for example after a mistaken selection. */
  resolve(): Promise<void>;
}

/** A selected phrase that asks for help raises an alert. */
export function isHelpPhrase(text: string): boolean {
  return /^\s*(i need help|help me|help)\b/i.test(text);
}
