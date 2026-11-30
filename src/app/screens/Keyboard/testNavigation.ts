import { flushSync } from "react-dom";
import { act, fireEvent, screen } from "@testing-library/react";

/** Use only visible controls; the production keyboard exposes one row at a time. */
export function keyboardNavigator(
  activate: (name: string) => void = (name) => {
    fireEvent.click(screen.getByRole("button", { name }));
  },
) {
  const has = (name: string) =>
    screen.queryAllByRole("button", { name }).length > 0;
  function main() {
    for (let depth = 0; depth < 4 && !has("Message controls"); depth++) {
      if (has("Back")) activate("Back");
      else if (has("More")) activate("More");
      else if (has("Keyboard")) activate("Keyboard");
      else throw new Error("No visible keyboard return control");
    }
    if (!has("Message controls"))
      throw new Error("Keyboard did not return to main");
  }
  function row(name: string) {
    if (screen.queryByRole("region", { name })) return;
    main();
    if (name === "Editing" || name === "Actions") activate("Message controls");
    activate(name);
  }
  function reveal(name: string) {
    if (!has(name) && has("More options")) activate("More options");
  }
  function choose(name: string) {
    if (has(name)) {
      activate(name);
      return;
    }
    const letter = /^[A-Z]$/.test(name) ? name : undefined;
    const group = ["ABCDEFG", "HIJKLMN", "OPQRST", "UVWXYZ"].find((g) =>
      letter ? g.includes(letter) : name === g[0] + "–" + g.at(-1),
    );
    if (group) {
      const range = group[0] + "–" + group.at(-1);
      if (!screen.queryByRole("region", { name: range })) {
        row("Letters");
        reveal(range);
        activate(range);
      }
      if (letter && !has(letter)) {
        const subset = group.match(/.{1,3}/g)!.find((s) => s.includes(letter))!;
        activate(
          subset.length === 1 ? subset : subset[0] + "–" + subset.at(-1),
        );
      }
      if (letter && has(letter)) activate(letter);
      return;
    }
    if (/^[0-9]$/.test(name)) {
      row("Numbers");
      const subset = ["012", "345", "678", "9"].find((g) => g.includes(name))!;
      const range = subset.length === 1 ? subset : subset[0] + "–" + subset.at(-1);
      reveal(range);
      activate(range);
      if (has(name)) activate(name);
      return;
    }
    if (/^[0-9]–[0-9]$/.test(name)) {
      row("Numbers");
      reveal(name);
      activate(name);
      return;
    }
    if (["Space", "Delete", "Speak"].includes(name)) row("Editing");
    else if (
      ["Home", "Phrases", "Clear", "Predict", "More Suggestions"].includes(name)
    )
      row("Actions");
    else if (name === "Numbers") {
      main();
    } else row("Predictions");
    if (!has(name) && has("More")) activate("More");
    reveal(name);
    activate(name);
  }
  return { choose, row, main };
}

export const pointerKeyboard = () =>
  keyboardNavigator((name) => {
    flushSync(() => fireEvent.click(screen.getByRole("button", { name })));
    act(() => {});
  });
