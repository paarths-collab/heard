import type { SelectableTarget, SelectionController } from "../../contracts";
import { BrowserInputAdapter } from "../controller/BrowserInputAdapter";

/** DOM-backed targets also identify their element, so an overlay cannot select through it. */
export interface ElementTarget extends SelectableTarget {
  getElement(): HTMLElement | null;
}

export class PointerDwellAdapter extends BrowserInputAdapter {
  readonly method = "pointer";
  readonly label = "Pointer dwell";

  protected connect(controller: SelectionController) {
    let hovered: SelectableTarget | undefined;

    function hit(event: MouseEvent, click = false) {
      const source = event.target;
      return controller.getTargets().find((target) => {
        const element = (target as Partial<ElementTarget>).getElement?.();
        if (element && source instanceof Node && !element.contains(source))
          return false;
        if (click && element && source instanceof Node) return true;
        const rect = target.getRect?.();
        return (
          rect &&
          event.clientX >= rect.left &&
          event.clientX < rect.right &&
          event.clientY >= rect.top &&
          event.clientY < rect.bottom
        );
      });
    }

    // Text fields take a normal click and typing. Treating them as selections
    // would start the post-selection lockout and swallow the next real click.
    const isField = (target: SelectableTarget | undefined) =>
      !!(target as Partial<ElementTarget> | undefined)
        ?.getElement?.()
        ?.matches("input, textarea, select, [contenteditable='true']");

    const reset = () => {
      hovered = undefined;
      controller.focus(null);
    };
    const move = (event: PointerEvent) => {
      if (
        document.hidden ||
        event.pointerType === "touch" ||
        event.isPrimary === false
      )
        return;
      const target = hit(event);
      if (target === hovered) return;
      hovered = target;
      if (target && !target.disabled && !isField(target))
        controller.beginDwell(this.durationMs, this.method, target.id);
      else controller.focus(target?.id ?? null);
    };
    const out = (event: PointerEvent) => {
      const element = (
        hovered as Partial<ElementTarget> | undefined
      )?.getElement?.();
      if (
        !event.relatedTarget ||
        (element &&
          (!(event.relatedTarget instanceof Node) ||
            !element.contains(event.relatedTarget)))
      )
        reset();
    };
    const click = (event: MouseEvent) => {
      if (event.button !== 0 || event.defaultPrevented) return;
      const target = hit(event, true);
      // Native fields own their click. A focus update during capture can render
      // a controlled checkbox back to its old value before React sees the change.
      if (!target || isField(target)) return;
      hovered = target;
      controller.focus(target.id);
      controller.confirm(this.method);
    };

    const events = new AbortController();
    const options = { signal: events.signal, capture: true };
    // Layout changes can dispatch pointerover under a stationary cursor.
    // Arm a new dwell only when the user actually moves onto the tile.
    document.addEventListener("pointermove", move, options);
    document.addEventListener("pointerout", out, options);
    document.addEventListener("pointercancel", reset, options);
    document.addEventListener("click", click, options);
    document.addEventListener("scroll", reset, options);
    document.addEventListener("visibilitychange", reset, options);
    window.addEventListener("blur", reset, options);
    window.addEventListener("resize", reset, options);
    return () => {
      events.abort();
      reset();
    };
  }
}
