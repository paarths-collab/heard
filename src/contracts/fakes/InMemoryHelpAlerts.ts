import type { HelpAlert, HelpAlertService } from "../alerts";
import { Emitter } from "./emitter";

/**
 * {@link HelpAlertService} kept in memory for one profile. Used in tests and
 * when Firebase is not configured, where the alarm still sounds on the device.
 */
export class InMemoryHelpAlerts implements HelpAlertService {
  private alert: HelpAlert | null = null;
  private readonly emitter = new Emitter<HelpAlert | null>();

  /** @param shared `false` when no family connection exists (Firebase not configured). */
  constructor(private readonly shared = true) {}

  async raise(): Promise<void> {
    this.set({
      status: "active",
      raisedAt: Date.now(),
      pending: false,
      ...(this.shared ? {} : { localOnly: true }),
    });
  }

  watch(listener: (alert: HelpAlert | null) => void): () => void {
    listener(this.alert);
    return this.emitter.add(listener);
  }

  watchProfile(
    _profileId: string,
    listener: (alert: HelpAlert | null) => void,
  ): () => void {
    return this.watch(listener);
  }

  async acknowledge(_profileId: string, raisedAt: number): Promise<void> {
    if (this.alert?.raisedAt !== raisedAt)
      throw new Error("This help alert has changed.");
    if (this.alert.status !== "active") return;
    this.set({ ...this.alert, status: "acknowledged", acknowledgedAt: Date.now() });
  }

  async resolve(): Promise<void> {
    // A resolved alert is no longer shown anywhere, as with Firestore.
    this.alert = null;
    this.emitter.emit(null);
  }

  private set(alert: HelpAlert) {
    this.alert = alert;
    this.emitter.emit(alert);
  }
}
