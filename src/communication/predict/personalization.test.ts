import { expect, it } from "vitest";
import {
  communicationProfile,
  personalReplies,
  relevantNotes,
  replyAvailable,
} from "./personalization";
import { relevantResponses } from "../../storage/records";

it("only supplies relevant explicit notes and bounds malformed persisted profiles", () => {
  const profile = communicationProfile({
    style: "brief",
    shareWithCloud: false,
    notes: [
      {
        id: "drink",
        kind: "preference",
        cues: "tea water drink",
        text: "I prefer tea without sugar.",
      },
      {
        id: "music",
        kind: "routine",
        cues: "evening music",
        text: "I like quiet music in the evening.",
      },
    ],
  });
  expect(
    relevantNotes("Would you like water?", profile).map((n) => n.id),
  ).toEqual(["drink"]);
  expect(relevantNotes("Which book?", profile)).toEqual([]);
  expect(communicationProfile()).toEqual({
    style: "default",
    notes: [],
    shareWithCloud: false,
  });
  const invalid = JSON.parse(
    '{"style":"loud","shareWithCloud":"true","notes":[null,{"id":"x","kind":"preference","cues":"  tea  ","text":"  no sugar  "},{"id":"x","kind":"routine","cues":"tea","text":"duplicate"}]}',
  );
  expect(communicationProfile(invalid)).toEqual({
    style: "default",
    shareWithCloud: false,
    notes: [{ id: "x", kind: "preference", cues: "tea", text: "no sugar" }],
  });
});

it("retrieves relevant chosen wording ahead of filler-heavy history and keeps alternatives free", () => {
  const selected = [
    {
      text: "Please open the door.",
      keywords: ["would", "you", "please", "door"],
      count: 40,
      lastUsedAt: 2,
    },
    {
      text: "Tea without sugar, please.",
      keywords: ["tea", "water"],
      count: 3,
      lastUsedAt: 1,
    },
  ];
  const ranked = relevantResponses(selected, "Would you like tea or water?", 1);
  expect(ranked[0]?.text).toBe("Tea without sugar, please.");
  const items = personalReplies(
    "Tea or water?",
    [
      { text: "Tea without sugar, please.", origin: "saved-phrase" },
      { text: "Water, please.", origin: "saved-phrase" },
      { text: "Something else.", origin: "saved-phrase" },
    ],
    ranked,
  );
  expect(items).toHaveLength(2);
  expect(items[0]).toMatchObject({ origin: "saved-phrase", selectionCount: 3 });
});

it("does not resurface an explicitly unavailable item as a learned or saved answer", () => {
  const question = "We are out of tea. Would you like water or juice?";
  expect(replyAvailable(question, "Tea without sugar, please.")).toBe(false);
  expect(replyAvailable(question, "Water, please.")).toBe(true);
  expect(replyAvailable("Would you like tea with no sugar?", "Tea, no sugar.")).toBe(true);
  expect(replyAvailable("Coffee is unavailable. Tea?", "Coffee, please.")).toBe(
    false,
  );
  expect(
    personalReplies(
      question,
      [{ text: "Tea, please.", origin: "saved-phrase" }],
      [
        {
          text: "Tea without sugar.",
          count: 9,
          lastUsedAt: 0,
          keywords: ["water"],
        },
      ],
    ),
  ).toEqual([]);
});
