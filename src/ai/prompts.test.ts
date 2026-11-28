import { expect, it } from "vitest";
import { replyPrompt, timeOfDay } from "./prompts";

it("maps the local hour to a coarse part of the day", () => {
  const at = (hour: number) => timeOfDay(new Date(2026, 10, 24, hour, 30));
  expect([4, 5, 11, 12, 16, 17, 21, 22, 0].map(at)).toEqual([
    "night",
    "morning",
    "morning",
    "afternoon",
    "afternoon",
    "evening",
    "evening",
    "night",
    "night",
  ]);
});

it("adds only the part of the day to the reply prompt", () => {
  const prompt = replyPrompt("Would you like music?", {
    recentUtterances: [],
    personal: [],
    timeOfDay: "evening",
  });
  expect(prompt).toContain("Time of day: evening");
  expect(prompt).not.toMatch(/\d{1,2}:\d{2}/);
  expect(replyPrompt("Tea?", { recentUtterances: [], personal: [] })).not.toContain("Time of day");
});
