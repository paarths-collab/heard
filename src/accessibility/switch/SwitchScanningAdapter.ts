import type { SelectionController } from "../../contracts";
import { BrowserInputAdapter } from "../controller/BrowserInputAdapter";

export class SwitchScanningAdapter extends BrowserInputAdapter {
  readonly method = "switch";
  readonly label = "Switch scanning";

  protected connect(controller: SelectionController) {
    if (controller.getState().activeSectionId === null)
      controller.moveFocus("next");

    const advance = () => {
      if (document.hidden) return;
      const { level, activeSectionId, focusedTargetId } = controller.getState();
      if (
        level === "target" &&
        activeSectionId !== null &&
        focusedTargetId !== null &&
        controller.getTargets(activeSectionId).at(-1)?.id === focusedTargetId
      ) {
        // Back is a navigation step after the last tile in each section.
        controller.focus(null);
      } else {
        controller.moveFocus("next");
      }
    };
    let timer = setInterval(advance, this.durationMs);
    const press = (event: KeyboardEvent) => {
      if (event.key !== " " && event.key !== "Enter") return;
      if (
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.defaultPrevented ||
        event.isComposing ||
        document.hidden ||
        !controller.getSections().length
      )
        return;
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable ||
          event.target.closest("input, textarea, select"))
      )
        return;
      event.preventDefault(); // Suppress scrolling and the browser's synthesized click.
      if (event.repeat) return;
      clearInterval(timer);
      // Give the newly highlighted item a full interval even on a late press.
      timer = setInterval(advance, this.durationMs);
      const state = controller.getState();
      if (state.coolingDown) return;
      if (state.level === "target" && state.focusedTargetId === null)
        controller.exitSection();
      else controller.confirm("switch");
    };
    // Focused controls such as the emulator buttons can claim their own keys.
    window.addEventListener("keydown", press);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", press);
      controller.exitSection();
    };
  }
}
