import type {
  FocusDirection,
  InputMethod,
  Listener,
  Section,
  SelectableTarget,
  SelectionController as ControllerContract,
  SelectionState,
} from "../../contracts";

const noDwell = { dwellTargetId: null, dwellProgress: 0 };

function adjacent(
  ids: string[],
  current: string | null,
  direction: FocusDirection,
) {
  const index = current === null ? -1 : ids.indexOf(current);
  const step = direction === "next" ? 1 : -1;
  if (index === -1) return (step === 1 ? ids[0] : ids.at(-1)) ?? null;
  return ids[(index + step + ids.length) % ids.length] ?? null;
}

export class SelectionController implements ControllerContract {
  private readonly sections = new Map<string, Section>();
  private readonly targets = new Map<string, SelectableTarget>();
  private readonly listeners = new Set<Listener<SelectionState>>();
  private state: SelectionState = {
    level: "section",
    activeSectionId: null,
    focusedTargetId: null,
    ...noDwell,
    coolingDown: false,
  };
  private dwellTimer?: ReturnType<typeof setTimeout>;
  private cooldown = 600;
  private enteredSectionId: string | null = null;

  get cooldownMs() {
    return this.cooldown;
  }
  setCooldownMs(ms: number) {
    if (Number.isFinite(ms)) this.cooldown = Math.max(0, ms);
  }

  registerSection(section: Section) {
    this.sections.set(section.id, section);
    return () => {
      if (this.sections.get(section.id) === section)
        this.unregisterSection(section.id);
    };
  }

  unregisterSection(id: string) {
    this.sections.delete(id);
    if (this.enteredSectionId === id) this.enteredSectionId = null;
    for (const target of this.getTargets(id)) this.targets.delete(target.id);
    if (this.state.activeSectionId === id) {
      this.navigate({
        level: "section",
        activeSectionId: null,
        focusedTargetId: null,
      });
    }
  }

  registerTarget(target: SelectableTarget) {
    this.targets.set(target.id, target);
    if (this.state.focusedTargetId === target.id) this.focus(null);
    return () => {
      if (this.targets.get(target.id) === target)
        this.unregisterTarget(target.id);
    };
  }

  unregisterTarget(id: string) {
    this.targets.delete(id);
    if (this.state.focusedTargetId === id) this.focus(null);
  }

  getSections() {
    return [...this.sections.values()];
  }
  getTargets(sectionId?: string) {
    const targets = [...this.targets.values()];
    return sectionId === undefined
      ? targets
      : targets.filter((t) => t.sectionId === sectionId);
  }

  focus(targetId: string | null) {
    const target = targetId === null ? undefined : this.targets.get(targetId);
    if (target && this.sections.has(target.sectionId)) {
      this.navigate({
        level: "target",
        activeSectionId: target.sectionId,
        focusedTargetId: target.id,
      });
    } else {
      this.navigate({ focusedTargetId: null });
    }
  }

  moveFocus(direction: FocusDirection) {
    const { level, activeSectionId, focusedTargetId } = this.state;
    if (level === "section") {
      this.navigate({
        activeSectionId: adjacent(
          [...this.sections.keys()],
          activeSectionId,
          direction,
        ),
      });
    } else if (activeSectionId !== null) {
      const ids = this.getTargets(activeSectionId).map((t) => t.id);
      this.focus(adjacent(ids, focusedTargetId, direction));
    }
  }

  enterSection(id = this.state.activeSectionId) {
    if (id === null || !this.sections.has(id)) return;
    this.enteredSectionId = id;
    this.navigate({
      level: "target",
      activeSectionId: id,
      focusedTargetId: this.getTargets(id)[0]?.id ?? null,
    });
  }

  exitSection() {
    this.enteredSectionId = null;
    this.navigate({ level: "section", focusedTargetId: null });
  }

  beginDwell(
    durationMs: number,
    method: InputMethod,
    targetId = this.state.focusedTargetId,
  ) {
    const target = targetId === null ? undefined : this.targets.get(targetId);
    if (
      !target ||
      target.disabled ||
      !this.sections.has(target.sectionId) ||
      !Number.isFinite(durationMs)
    ) {
      this.cancelDwell();
      return;
    }
    clearTimeout(this.dwellTimer);

    const start = performance.now();
    const duration = Math.max(0, durationMs);
    const tick = () => {
      const timer = this.dwellTimer;
      const elapsed = performance.now() - start;
      const progress = duration === 0 ? 1 : Math.min(1, elapsed / duration);
      this.publish({ dwellProgress: progress });
      // A subscriber may cancel or move focus in response to the update.
      if (this.dwellTimer !== timer || this.state.dwellTargetId !== targetId)
        return;
      if (progress === 1) {
        this.confirm(method);
      } else {
        this.dwellTimer = setTimeout(tick, Math.min(32, duration - elapsed));
      }
    };

    this.dwellTimer = setTimeout(tick, Math.min(32, duration));
    this.publish({
      level: "target",
      activeSectionId: target.sectionId,
      focusedTargetId: target.id,
      dwellTargetId: target.id,
      dwellProgress: 0,
    });
  }

  cancelDwell() {
    clearTimeout(this.dwellTimer);
    if (this.state.dwellTargetId !== null) this.publish(noDwell);
  }

  confirm(method: InputMethod): boolean {
    if (this.state.coolingDown) {
      this.cancelDwell();
      return false;
    }
    if (this.state.level === "section") {
      if (this.state.activeSectionId === null) return false;
      this.enterSection();
      return true;
    }
    const id = this.state.focusedTargetId;
    const target = id === null ? undefined : this.targets.get(id);
    if (!target || target.disabled) {
      this.cancelDwell();
      return false;
    }
    // A direct gaze hit may identify a tile before its section has been chosen.
    if (method !== "pointer" && this.enteredSectionId !== target.sectionId) {
      this.enterSection(target.sectionId);
      return true;
    }
    // Lock before invoking application code, including synchronous listeners.
    clearTimeout(this.dwellTimer);
    if (this.cooldownMs > 0) {
      setTimeout(() => this.publish({ coolingDown: false }), this.cooldownMs);
    }
    this.publish({ ...noDwell, coolingDown: this.cooldownMs > 0 });
    target.onActivate(method);
    return true;
  }

  getState() {
    return this.state;
  }

  subscribe(listener: Listener<SelectionState>) {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private navigate(patch: Partial<SelectionState>) {
    clearTimeout(this.dwellTimer);
    this.publish({ ...patch, ...noDwell });
  }

  private publish(patch: Partial<SelectionState>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener(this.state);
  }
}
