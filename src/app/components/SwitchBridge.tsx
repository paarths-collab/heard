import { useEffect, useRef } from "react";
import { isHelpPhrase } from "../../contracts";
import { switchHub } from "../../accessibility/serial/switchHub";
import { usePhrasePlayback } from "../layout/phrasePlayback";
import { useServices } from "../services/ServicesProvider";
import { usePhrases } from "./usePhrases";

/**
 * Turns switch-box events into app actions, the same way for a real Arduino
 * and the emulated one:
 * - SELECT acts as the switch key (Space) for switch scanning.
 * - NEXT moves the highlight, for two-button scanning.
 * - In Hardware Lab, emulated SELECT and NEXT go to the demo board.
 * - HELP says the help phrase, which also raises the family alert. The board
 *   only sends HELP after a one-second hold, so it is a deliberate choice.
 */
export function SwitchBridge() {
  const { selection } = useServices();
  const playback = usePhrasePlayback();
  const { phrases } = usePhrases();
  const helpText = phrases.find((phrase) => isHelpPhrase(phrase.text))?.text ?? "I need help.";
  const help = useRef(helpText);
  useEffect(() => {
    help.current = helpText;
  }, [helpText]);

  useEffect(
    () =>
      switchHub.onEvent((event, source) => {
        // A page with its own scanning demo handles SELECT and NEXT itself.
        if (
          (event === "SELECT" || event === "NEXT") &&
          source === "emulator" &&
          switchHub.captured
        )
          return;
        if (event === "SELECT")
          window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));
        else if (event === "NEXT") selection.moveFocus("next");
        else if (event === "HELP") playback.select(help.current);
      }),
    [selection, playback],
  );
  return null;
}
