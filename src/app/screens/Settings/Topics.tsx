import { Account, Names } from "./Identity";
import { MediaTest, Model, Voice } from "./DeviceTests";
import { Input, Privacy } from "./Preferences";
import { Panel } from "./Panel";
import { SetupGetToKnowMe } from "./Personalization";

export const setupSteps = [
  "Account",
  "Names",
  "Language",
  "Camera",
  "Microphone",
  "Audio output",
  "Input method",
  "On-device AI",
  "Privacy",
  "Get to know me",
] as const;
export type SetupStep = (typeof setupSteps)[number];

export function Topic({
  topic,
  setup,
  next,
}: {
  topic: SetupStep;
  setup?: boolean;
  next(): void;
}) {
  switch (topic) {
    case "Account":
      return <Account setup={setup} next={next} />;
    case "Names":
      return <Names />;
    case "Language":
      return (
        <Panel title="Language">
          <p>English is the available communication language.</p>
        </Panel>
      );
    case "Camera":
      return <MediaTest camera />;
    case "Microphone":
      return <MediaTest camera={false} />;
    case "Audio output":
      return <Voice />;
    case "Input method":
      return <Input />;
    case "On-device AI":
      return <Model />;
    case "Privacy":
      return <Privacy />;
    case "Get to know me":
      return <SetupGetToKnowMe next={next} />;
  }
}
