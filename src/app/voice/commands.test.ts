import { expect, it } from "vitest";
import { matchVoiceCommand } from "./commands";

it.each([
  // Pages, phrased many ways.
  ["Take me to the settings page", "/settings"],
  ["take me to setting", "/settings"],
  ["open settings please", "/settings"],
  ["I want to change privacy", "/settings?section=Privacy"],
  ["open privacy settings", "/settings?section=Privacy"],
  ["switch to smart hybrid", "/settings?section=Privacy"],
  ["Go home", "/"],
  ["back to the main screen", "/"],
  ["take me to the keyboard", "/keyboard"],
  ["I want to type a message", "/keyboard"],
  ["show my saved phrases", "/phrases"],
  ["change how I control it", "/settings?section=Input+method"],
  ["set up eye tracking", "/settings?section=Input+method"],
  ["what do you remember about me", "/settings?section=What+Heard+remembers"],
  ["open the gaze lab", "/gaze-lab"],
  ["connect the arduino switch", "/settings?section=Arduino+switch"],
  ["open the hardware lab", "/hardware-lab"],
  ["I want to add a caregiver", "/settings?section=Add+caregiver"],
  ["go back", "back"],
  // The conversation, which lives on Home.
  ["I want to go to conversation page", "/?panel=conversation"],
  ["take me to the conversations", "/?panel=conversation"],
  ["open replies", "/?panel=conversation"],
  ["conversation", "/?panel=conversation"],
  ["start conversation", "/?panel=conversation&listen=1"],
  ["start listening", "/?panel=conversation&listen=1"],
  ["can you listen to my family", "/?panel=conversation&listen=1"],
  ["stop listening", "stop-listening"],
  ["end the conversation", "stop-listening"],
  ["rest mode", "/?panel=rest"],
  ["I need a break, pause", "/?panel=rest"],
  ["repeat the last message", "/?panel=speech"],
])("%s → %s", (spoken, to) => {
  expect(matchVoiceCommand(spoken)?.to).toBe(to);
});

it("returns nothing for speech that is not a command", () => {
  expect(matchVoiceCommand("")).toBeNull();
  expect(matchVoiceCommand("   ")).toBeNull();
  expect(matchVoiceCommand("the weather is nice today")).toBeNull();
  expect(matchVoiceCommand("please")).toBeNull();
});
