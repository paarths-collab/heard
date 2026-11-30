import type { SelectableTarget, SelectionController } from "../../contracts";
import type { ElementTarget } from "../pointer/PointerDwellAdapter";
import { quadrant, type Point, type Quadrant } from "./geometry";

// Use the displayed 2×2 grid's centre lines. Headers and the composition area
// can put its horizontal gutter well below the viewport's halfway point.
export function gazePanel(targets: readonly SelectableTarget[]) {
  if (targets.length === 0 || targets.length > 4) return null;
  const grid = (targets[0] as Partial<ElementTarget>).getElement?.()
    ?.parentElement;
  // A single large tile can be used directly, including a lab's return tile.
  if (grid && targets.length > 1) {
    const style = getComputedStyle(grid);
    if (
      style.visibility !== "visible" ||
      style.display !== "grid" ||
      style.gridTemplateColumns.split(" ").length !== 2
    )
      return null;
  }
  const cells = [];
  for (const target of targets) {
    const element = (target as Partial<ElementTarget>).getElement?.();
    if (
      element &&
      (element.parentElement !== grid ||
        element.closest("[hidden], [inert]") ||
        getComputedStyle(element).visibility !== "visible")
    )
      return null;
    const rect = target.getRect?.();
    if (
      target.sectionId !== targets[0]?.sectionId ||
      !rect ||
      rect.width < 120 ||
      rect.height < 120
    )
      return null;
    cells.push({ rect, target });
  }
  const columns = [...new Set(cells.map((cell) => cell.rect.left))].sort(
    (a, b) => a - b,
  );
  const rows = [...new Set(cells.map((cell) => cell.rect.top))].sort(
    (a, b) => a - b,
  );
  if (columns.length > 2 || rows.length > 2) return null;
  const slots = new Map<number, SelectableTarget>();
  for (const { rect, target } of cells) {
    const slot = rows.indexOf(rect.top) * 2 + columns.indexOf(rect.left);
    if (slots.has(slot)) return null;
    slots.set(slot, target);
  }
  const left = columns[0]!;
  const top = rows[0]!;
  const first = cells.find(
    (cell) => cell.rect.left === left && cell.rect.top === top,
  );
  if (!first) return null;
  const width = first.rect.width + (columns[1] ?? first.rect.right) - left;
  const height = first.rect.height + (rows[1] ?? first.rect.bottom) - top;
  return { slots, left, top, width, height };
}

export class GazeDwell {
  private previous: Quadrant | null = null;
  private target?: SelectableTarget;
  private stale?: ReturnType<typeof setTimeout>;

  constructor(private readonly controller: SelectionController) {}

  update(point: Point | null, duration: number) {
    const panel = gazePanel(this.controller.getTargets());
    const region =
      panel &&
      point &&
      quadrant(
        { x: point.x - panel.left, y: point.y - panel.top },
        panel,
        this.previous,
      );
    const target = region !== null ? panel?.slots.get(region) : undefined;
    if (!target || target.disabled) {
      this.reset();
      return;
    }
    clearTimeout(this.stale);
    // A stalled camera may never deliver a null callback.
    this.stale = setTimeout(() => this.reset(), 300);
    this.previous = region;
    if (this.target === target) return;
    this.controller.cancelDwell();
    if (this.controller.getState().coolingDown) return;
    this.target = target;
    this.controller.enterSection(target.sectionId);
    this.controller.beginDwell(duration, "gaze", target.id);
  }

  reset() {
    clearTimeout(this.stale);
    if (this.target) this.controller.focus(null);
    this.previous = null;
    this.target = undefined;
  }
}
