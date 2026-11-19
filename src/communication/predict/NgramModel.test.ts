import { describe, expect, it } from "vitest";
import { NgramModel } from "./index";

describe("local word prediction", () => {
  it("backs off from two preceding words to one, then to vocabulary by frequency", () => {
    const model = new NgramModel([
      { text: "Please bring water." },
      "Always bring tea.",
      "Always bring tea.",
    ]);
    expect(model.suggestNext("Please bring", 3)).toEqual([
      "water",
      "tea",
      "bring",
    ]);
    expect(model.suggestNext("Could you bring", 2)).toEqual(["tea", "water"]);
    expect(model.suggestNext("Unknown", 1)).toEqual(["bring"]);
    expect(model.suggestNext("", 3)).toEqual(["bring", "always", "tea"]);
    expect(model.suggestNext("please bring.", 1)).toEqual(["bring"]);
  });

  it("ranks only matching completions using the same backoff and alphabetical tie-break", () => {
    const model = new NgramModel([
      "Some toast",
      "Some tea",
      "Black tea",
      "Tomatoes",
    ]);
    expect(model.complete(" T ", "some", 3)).toEqual([
      "tea",
      "toast",
      "tomatoes",
    ]);
    expect(model.complete("TO", "some", 1)).toEqual(["toast"]);
    expect(model.complete("xyz", "some")).toEqual([]);
    expect(model.complete("", "Some", 0)).toEqual([]);
  });

  it("counts an incremental selection once and keeps sentence and message boundaries", () => {
    const model = new NgramModel([
      "Try tea",
      "Try milk. Ask later",
      "Common common common",
    ]);
    expect(model.suggestNext("try", 2)).toEqual(["milk", "tea"]);
    expect(model.suggestNext("milk", 1)).toEqual(["common"]);
    expect(model.suggestNext("later", 1)).toEqual(["common"]);
    model.learn("Try tea");
    expect(model.suggestNext("try", 2)).toEqual(["tea", "milk"]);
    model.train(["I’m ready!", "I'm going."]);
    expect(model.suggestNext("I’m", 2)).toEqual(["going", "ready"]);
    expect(model.complete("I’", "")).toEqual(["i'm"]);
    expect(model.complete("te", "")).toEqual([]);
  });

  it("round trips a snapshot and continues learning independently", () => {
    const model = new NgramModel([
      "Water please",
      "More water now",
      "More water please",
    ]);
    const restored = NgramModel.deserialize(model.serialize());
    expect(restored.suggestNext("More water")).toEqual(
      model.suggestNext("More water"),
    );
    expect(restored.complete("P", "water", 2)).toEqual(["please"]);
    expect(restored.serialize()).toBe(model.serialize());
    restored.learn("More water now");
    expect(restored.suggestNext("more water", 1)).toEqual(["now"]);
    expect(model.suggestNext("water", 1)).toEqual(["please"]);
    expect(restored.suggestNext("water", 1)).toEqual(["now"]);
  });

  it("handles an empty vocabulary and words with object prototype names", () => {
    const model = new NgramModel();
    model.learn("!!?");
    expect(NgramModel.deserialize(model.serialize()).suggestNext("")).toEqual(
      [],
    );
    model.learn("Constructor constructor");
    expect(
      NgramModel.deserialize(model.serialize()).suggestNext("constructor"),
    ).toEqual(["constructor"]);
  });

  it.each([
    "bad",
    "null",
    '{"version":2,"counts":{}}',
    '{"version":1,"counts":[]}',
    '{"version":1,"counts":{"":[]}}',
    '{"version":1,"counts":{"":{"word":-1}}}',
  ])("rejects invalid snapshots (%s)", (serialized) => {
    expect(() => NgramModel.deserialize(serialized)).toThrow();
  });
});
