import fixture from "../../docs/eval/testset.json";

export type Item =
  | ({ kind: "reply" } & (typeof fixture.questions)[number])
  | ({ kind: "abbreviation" } & (typeof fixture.abbreviations)[number]);

export const fixtureVersion = fixture.version;
export const items: Item[] = [
  ...fixture.questions.map((q) => ({ kind: "reply" as const, ...q })),
  ...fixture.abbreviations.map((a) => ({
    kind: "abbreviation" as const,
    ...a,
  })),
];
