import { flushSync } from "react-dom";
import { fireEvent, screen } from "@testing-library/react";

/** Explicit paths through the patient panels, never through hidden targets. */
export function homeButton(label: string) {
  const button = (name: string) => screen.queryByRole("button", { name });
  const click = (name: string) =>
    flushSync(() => fireEvent.click(screen.getByRole("button", { name })));
  if (button(label)) return button(label)!;
  if (!button("Home") && button("Conversation")) click("Conversation");
  if (button("Home")) click("Home");
  if (button(label)) return button(label)!;
  click("More");
  if (button(label)) return button(label)!;
  if (!button("Controls") && !button("Conversation")) click("More options");
  if (button(label)) return button(label)!;
  const speech = [
    "Stop",
    "Repeat last",
    "Speech controls",
    "Phrase Library",
    "Settings",
  ];
  click(speech.includes(label) ? "Controls" : "Conversation");
  if (button(label)) return button(label)!;
  if (["Stop", "Repeat last"].includes(label)) click("Speech controls");
  else if (
    ["Record next question", "Retry question", "Microphone setup"].includes(
      label,
    )
  )
    click("Microphone controls");
  else if (label === "Settings") click("More options");
  if (!button(label))
    throw new Error("Patient navigation did not reach " + label);
  return button(label)!;
}
