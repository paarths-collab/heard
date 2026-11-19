import { useNavigate, useSearchParams } from "react-router-dom";
import { useKeyboardPreferences } from "../Keyboard/useKeyboardPreferences";
import { Page, Panel } from "./Panel";
import { Caregivers } from "./Caregivers";
import {
  Gesture,
  History,
  Layout,
  Timing,
  type RangeSetting,
} from "./Preferences";
import { setupSteps, Topic } from "./Topics";

const groups: Record<string, readonly string[]> = {
  Profile: ["Account", "Names", "Language"],
  "Devices and voice": [
    "Camera",
    "Microphone",
    "Audio output",
    "Listening session length",
  ],
  Access: [
    "Input method",
    "Dwell time",
    "Scan interval",
    "Head select gesture",
    "Gesture hold time",
    "Neutral dwell time",
    "Four-target keyboard",
  ],
  "Privacy and AI": ["Privacy", "On-device AI", "History"],
  Caregivers: ["Add caregiver", "Active caregivers"],
};
const timings: Record<string, RangeSetting> = {
  "Dwell time": "dwellMs",
  "Scan interval": "scanIntervalMs",
  "Gesture hold time": "headSelectHoldMs",
  "Neutral dwell time": "headNeutralDwellMs",
  "Listening session length": "listeningSessionMinutes",
};

export default function Settings() {
  const prefs = useKeyboardPreferences();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  if (!prefs)
    return (
      <>
        <h1>Settings</h1>
        <p role="status">Opening settings…</p>
      </>
    );
  const needsSetup = !prefs.profileId;
  const name = params.get("section") ?? "";
  const group = Object.keys(groups).find((key) => groups[key]!.includes(name));
  const children = Object.hasOwn(groups, name) ? groups[name] : undefined;
  const topic = setupSteps.find((step) => step === name);
  const setting = Object.hasOwn(timings, name) ? timings[name] : undefined;
  const open = (section: string) =>
    setParams(section ? { section } : {}, { replace: true });
  const home = !children && !group;
  const leave = {
    label: home ? "Home" : "Back",
    run: () => (home ? navigate("/") : open(group ?? "")),
  };
  function content() {
    if (topic) return <Topic topic={topic} next={() => navigate("/setup")} />;
    if (setting) return <Timing setting={setting} />;
    switch (name) {
      case "Head select gesture":
        return <Gesture />;
      case "Four-target keyboard":
        return <Layout />;
      case "History":
        return <History />;
      case "Add caregiver":
      case "Active caregivers":
        return <Caregivers invite={name === "Add caregiver"} />;
      default:
        return (
          <Panel
            title={children ? name : "Choose a section"}
            actions={[
              ...(children ?? Object.keys(groups)).map((label) => ({
                label,
                run: () => open(label),
              })),
              ...(name === "Privacy and AI"
                ? [{ label: "AI Dashboard", run: () => navigate("/ai") }]
                : []),
              ...(home && needsSetup
                ? [
                    {
                      label: "Set up this device",
                      run: () => navigate("/setup"),
                    },
                  ]
                : []),
            ]}
          />
        );
    }
  }
  return (
    <Page
      key={name}
      title="Settings"
      eyebrow={group}
      prefs={prefs}
      leave={leave}
    >
      {content()}
    </Page>
  );
}
