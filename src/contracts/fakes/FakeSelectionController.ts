import type { Listener, Unsubscribe } from "../common";
import type {
  FocusDirection,
  InputMethod,
  Section,
  SelectableTarget,
  SelectionController,
  SelectionState,
} from "../selection";
import { Emitter } from "./emitter";

const INITIAL: SelectionState = {
  level: "section",
  activeSectionId: null,
  focusedTargetId: null,
  dwellTargetId: null,
  dwellProgress: 0,
  coolingDown: false,
};

/**
 * Simple {@link SelectionController} so screens render before T03 lands.
 * Dwell jumps from 0 to 1 when its timer fires (no animation). Activation
 * still happens only through {@link confirm}.
 */
export class FakeSelectionController implements SelectionController {
  /** {@inheritDoc SelectionController.cooldownMs} */
  cooldownMs = 600;

  private readonly sections = new Map<string, Section>();
  private readonly targets = new Map<string, SelectableTarget>();
  private state: SelectionState = INITIAL;
  private readonly emitter = new Emitter<SelectionState>();
  private dwellTimer: ReturnType<typeof setTimeout> | undefined;
  private cooldownTimer: ReturnType<typeof setTimeout> | undefined;

  /** {@inheritDoc SelectionController.registerSection} */
  registerSection(section: Section): Unsubscribe {
    this.sections.set(section.id, section);
    return () => this.unregisterSection(section.id);
  }

  /** {@inheritDoc SelectionController.unregisterSection} */
  unregisterSection(sectionId: string): void {
    this.sections.delete(sectionId);
    if (this.state.activeSectionId === sectionId) {
      this.cancelDwell();
      this.set({
        level: "section",
        activeSectionId: null,
        focusedTargetId: null,
      });
    }
  }

  /** {@inheritDoc SelectionController.registerTarget} */
  registerTarget(target: SelectableTarget): Unsubscribe {
    this.targets.set(target.id, target);
    return () => this.unregisterTarget(target.id);
  }

  /** {@inheritDoc SelectionController.unregisterTarget} */
  unregisterTarget(targetId: string): void {
    this.targets.delete(targetId);
    if (this.state.dwellTargetId === targetId) this.cancelDwell();
    if (this.state.focusedTargetId === targetId)
      this.set({ focusedTargetId: null });
  }

  /** {@inheritDoc SelectionController.getSections} */
  getSections(): readonly Section[] {
    return [...this.sections.values()];
  }

  /** {@inheritDoc SelectionController.getTargets} */
  getTargets(sectionId?: string): readonly SelectableTarget[] {
    const all = [...this.targets.values()];
    return sectionId === undefined
      ? all
      : all.filter((target) => target.sectionId === sectionId);
  }

  /** {@inheritDoc SelectionController.focus} */
  focus(targetId: string | null): void {
    this.cancelDwell();
    const target = targetId === null ? undefined : this.targets.get(targetId);
    this.set({
      focusedTargetId: target?.id ?? null,
      ...(target ? { level: "target", activeSectionId: target.sectionId } : {}),
    });
  }

  /** {@inheritDoc SelectionController.moveFocus} */
  moveFocus(direction: FocusDirection): void {
    this.cancelDwell();
    const step = direction === "next" ? 1 : -1;
    if (this.state.level === "section") {
      const ids = this.getSections().map((section) => section.id);
      this.set({
        activeSectionId: cycle(ids, this.state.activeSectionId, step),
      });
    } else {
      const ids = this.getTargets(this.state.activeSectionId ?? undefined).map(
        (target) => target.id,
      );
      this.set({
        focusedTargetId: cycle(ids, this.state.focusedTargetId, step),
      });
    }
  }

  /** {@inheritDoc SelectionController.enterSection} */
  enterSection(sectionId?: string): void {
    const id = sectionId ?? this.state.activeSectionId;
    if (id === null || !this.sections.has(id)) return;
    this.cancelDwell();
    this.set({
      level: "target",
      activeSectionId: id,
      focusedTargetId: this.getTargets(id)[0]?.id ?? null,
    });
  }

  /** {@inheritDoc SelectionController.exitSection} */
  exitSection(): void {
    this.cancelDwell();
    this.set({ level: "section", focusedTargetId: null });
  }

  /** {@inheritDoc SelectionController.beginDwell} */
  beginDwell(durationMs: number, method: InputMethod, targetId?: string): void {
    this.cancelDwell();
    const id = targetId ?? this.state.focusedTargetId;
    if (id === null || !this.targets.has(id)) return;
    if (id !== this.state.focusedTargetId) this.focus(id);
    this.set({ dwellTargetId: id, dwellProgress: 0 });
    this.dwellTimer = setTimeout(() => {
      this.dwellTimer = undefined;
      this.set({ dwellProgress: 1 });
      this.confirm(method);
    }, durationMs);
  }

  /** {@inheritDoc SelectionController.cancelDwell} */
  cancelDwell(): void {
    clearTimeout(this.dwellTimer);
    this.dwellTimer = undefined;
    if (this.state.dwellTargetId !== null || this.state.dwellProgress !== 0) {
      this.set({ dwellTargetId: null, dwellProgress: 0 });
    }
  }

  /** {@inheritDoc SelectionController.confirm} */
  confirm(method: InputMethod): boolean {
    if (this.state.coolingDown) return false;
    if (this.state.level === "section") {
      if (this.state.activeSectionId === null) return false;
      this.enterSection();
      return true;
    }
    const id = this.state.focusedTargetId;
    const target = id === null ? undefined : this.targets.get(id);
    this.cancelDwell();
    if (!target || target.disabled) return false;
    this.set({ coolingDown: true });
    this.cooldownTimer = setTimeout(
      () => this.set({ coolingDown: false }),
      this.cooldownMs,
    );
    target.onActivate(method);
    return true;
  }

  /** {@inheritDoc SelectionController.setCooldownMs} */
  setCooldownMs(ms: number): void {
    this.cooldownMs = ms;
  }

  /** {@inheritDoc SelectionController.getState} */
  getState(): SelectionState {
    return this.state;
  }

  /** {@inheritDoc SelectionController.subscribe} */
  subscribe(listener: Listener<SelectionState>): Unsubscribe {
    listener(this.state);
    return this.emitter.add(listener);
  }

  /** Clear timers. Call in test teardown. */
  dispose(): void {
    clearTimeout(this.dwellTimer);
    clearTimeout(this.cooldownTimer);
  }

  private set(patch: Partial<SelectionState>): void {
    this.state = { ...this.state, ...patch };
    this.emitter.emit(this.state);
  }
}

function cycle(
  ids: string[],
  current: string | null,
  step: number,
): string | null {
  if (ids.length === 0) return null;
  const index = current === null ? -1 : ids.indexOf(current);
  if (index === -1) return step > 0 ? ids[0]! : ids[ids.length - 1]!;
  return ids[(index + step + ids.length) % ids.length]!;
}
