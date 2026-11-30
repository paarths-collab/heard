import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type {
  HeadSelectGesture,
  LocalPreferences,
  PrivacyMode,
} from "../../../contracts";
import { inputAdaptersFor } from "../../../accessibility/registry";
import { useServices } from "../../services/ServicesProvider";
import { Panel, usePage, useOperation, usePreferenceChange } from "./Panel";

const modes: Record<PrivacyMode, string> = {
  private: "Private",
  smartHybrid: "Smart Hybrid",
  cloudEnhanced: "Cloud Enhanced",
};
export function Privacy() {
  const { preferences } = useServices();
  const { prefs } = usePage();
  const change = usePreferenceChange();
  const [choosing, setChoosing] = useState(false);
  const [permission, setPermission] = useState<"cloudText" | "cloudAudio">();
  if (permission)
    return (
      <Panel
        title={
          permission === "cloudText"
            ? "Allow cloud text?"
            : "Allow cloud audio?"
        }
        hideNavigation
        busy={change.busy}
        notice={change.notice}
        actions={[
          { label: "Cancel", run: () => setPermission(undefined) },
          {
            label:
              permission === "cloudText"
                ? "Allow cloud text"
                : "Allow cloud audio",
            run: () =>
              change.run(async () => {
                const current = await preferences.get();
                if (current.privacyMode === "private")
                  throw new Error("Choose a cloud mode first.");
                await preferences.update({
                  consent: { ...current.consent, [permission]: true },
                });
                setPermission(undefined);
              }, "Could not save permission. Please retry."),
          },
        ]}
      >
        <p>
          {permission === "cloudText"
            ? "Google’s AI may receive your question or abbreviation, configured name, the part of the day, up to three recent utterances, five approved phrases and three selected replies."
            : "Short microphone recordings may be sent to Google’s AI for transcription. The app does not save audio or transcripts in Firestore."}
        </p>
        <p>
          You can turn this off here at any time. Text and audio permissions are
          separate.
        </p>
      </Panel>
    );
  if (choosing)
    return (
      <Panel
        title="Choose privacy mode"
        back={{ label: "Back", run: () => setChoosing(false) }}
        busy={change.busy}
        notice={change.notice}
        actions={(Object.keys(modes) as PrivacyMode[]).map((mode) => ({
          label: modes[mode],
          run: () =>
            change.run(async () => {
              await preferences.update(
                mode === "private" || prefs.privacyMode === "private"
                  ? {
                      privacyMode: mode,
                      consent: { cloudText: false, cloudAudio: false },
                    }
                  : { privacyMode: mode },
              );
              setChoosing(false);
            }, "Could not save the privacy mode."),
        }))}
      >
        <p>
          Private keeps AI on this device and turns both cloud permissions off.
          Smart Hybrid tries local AI first. Cloud Enhanced uses cloud AI for
          suggestions with your permission.
        </p>
      </Panel>
    );
  return (
    <Panel
      title="Privacy"
      busy={change.busy}
      notice={change.notice}
      actions={[
        { label: "Change privacy mode", run: () => setChoosing(true) },
        ...(["cloudText", "cloudAudio"] as const).map((key) => ({
          label:
            (key === "cloudText" ? "Cloud text" : "Cloud audio") +
            (prefs.privacyMode !== "private" && prefs.consent[key]
              ? " on"
              : " off"),
          disabled: prefs.privacyMode === "private",
          run: () =>
            prefs.consent[key]
              ? change.save({ consent: { ...prefs.consent, [key]: false } })
              : setPermission(key),
        })),
      ]}
    >
      <p>
        Current mode · <strong>{modes[prefs.privacyMode]}</strong>
      </p>
      <p>
        Private keeps processing on this device. Cloud text and audio each need
        separate permission. We explain what is shared before you enable either.
      </p>
    </Panel>
  );
}

export function History() {
  const { selectedResponses } = useServices();
  const { prefs } = usePage();
  const change = usePreferenceChange();
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState("");
  if (confirm)
    return (
      <Panel
        title="Delete history?"
        busy={change.busy}
        notice={change.notice}
        back={{ label: "Cancel", run: () => setConfirm(false) }}
        actions={[
          {
            label: "Confirm delete history",
            run: () =>
              change.run(async () => {
                await selectedResponses.clear();
                setMessage("History deleted.");
                setConfirm(false);
              }, "Could not delete history. Try again."),
          },
        ]}
      >
        <p>
          This permanently removes previously selected replies and learned word
          patterns from this device. Your saved phrases stay available.
        </p>
      </Panel>
    );
  return (
    <Panel
      title="History"
      notice={change.notice || message}
      busy={change.busy}
      actions={[
        {
          label: prefs.historyEnabled ? "History on" : "History off",
          run: () => change.save({ historyEnabled: !prefs.historyEnabled }),
        },
        {
          label: "Delete history",
          run: () => {
            setMessage("");
            setConfirm(true);
          },
        },
      ]}
    >
      <p>
        Save replies you select on this device to personalize future
        suggestions.
      </p>
    </Panel>
  );
}

export function Input() {
  const { prefs } = usePage();
  const { preferences } = useServices();
  const navigate = useNavigate();
  const location = useLocation();
  const op = useOperation();
  const inputAdapters = inputAdaptersFor(preferences);
  const active = inputAdapters.find(
    (item) => item.method === prefs.inputMethod,
  );
  return (
    <Panel
      title="Input method"
      busy={op.busy}
      notice={op.notice}
      actions={inputAdapters.map((adapter) => ({
        label: adapter.label,
        run: () =>
          op.run(async () => {
            await preferences.update({ inputMethod: adapter.method });
            if (adapter.CalibrationComponent)
              navigate("/calibrate/" + adapter.method, {
                state: {
                  fromSetup: location.pathname === "/setup",
                  previousMethod: prefs.inputMethod,
                },
              });
          }, "Could not save the input method. Try again."),
      }))}
    >
      <p>Current method · {active?.label}</p>
      <p>Choosing head control or webcam gaze opens calibration.</p>
    </Panel>
  );
}

const ranges = {
  dwellMs: ["Dwell time", 800, 3000, 100],
  scanIntervalMs: ["Scan interval", 800, 3000, 100],
  headSelectHoldMs: ["Gesture hold time", 300, 2000, 100],
  headNeutralDwellMs: ["Neutral dwell time", 800, 5000, 100],
  listeningSessionMinutes: ["Listening session length", 1, 30, 1],
} as const;
export type RangeSetting = keyof typeof ranges;

export function Timing({ setting }: { setting: RangeSetting }) {
  const { prefs } = usePage();
  const change = usePreferenceChange();
  const [label, min, max, step] = ranges[setting];
  const value = prefs[setting];
  const unit = setting === "listeningSessionMinutes" ? " min" : " ms";
  const { preferences } = useServices();
  const navigate = useNavigate();
  const calibrate = prefs.inputMethod === "gaze" && setting === "dwellMs";
  function adjust(delta: number) {
    return change.run(async () => {
      await preferences.update({
        [setting]: Math.max(min, Math.min(max, value + delta)),
      });
      // The input registry restarts gaze when dwell timing changes.
      if (calibrate) navigate("/calibrate/gaze");
    }, "Could not save this setting. Try again.");
  }
  return (
    <Panel
      title={label}
      busy={change.busy}
      notice={change.notice}
      actions={[
        {
          label: "Decrease",
          disabled: value <= min,
          run: () => adjust(-step),
        },
        {
          label: "Increase",
          disabled: value >= max,
          run: () => adjust(step),
        },
      ]}
    >
      <p aria-live="polite">
        <strong>
          {value}
          {unit}
        </strong>{" "}
        · Range {min}–{max}
        {unit}
      </p>
      {calibrate && <p>Changing gaze dwell time opens calibration again.</p>}
    </Panel>
  );
}

const gestures: Record<HeadSelectGesture, string> = {
  mouthOpen: "Mouth open",
  browRaise: "Brow raise",
  longBlink: "Long blink",
  neutralDwell: "Neutral dwell",
};
export function Gesture() {
  const { prefs } = usePage();
  const change = usePreferenceChange();
  return (
    <Panel
      title="Head select gesture"
      busy={change.busy}
      notice={change.notice}
      actions={(Object.keys(gestures) as HeadSelectGesture[]).map((key) => ({
        label: gestures[key],
        run: () => change.save({ headSelectGesture: key }),
      }))}
    >
      <p>Current gesture · {gestures[prefs.headSelectGesture]}</p>
    </Panel>
  );
}

export function Layout() {
  const { prefs } = usePage();
  const change = usePreferenceChange();
  return (
    <Panel
      title="Four-target keyboard"
      busy={change.busy}
      notice={change.notice}
      actions={(
        Object.keys(
          prefs.fourTargetLayout,
        ) as (keyof LocalPreferences["fourTargetLayout"])[]
      ).map((method) => ({
        label:
          method +
          (method === "gaze" || prefs.fourTargetLayout[method]
            ? " on"
            : " off"),
        disabled: method === "gaze",
        run: () =>
          change.save({
            fourTargetLayout: {
              ...prefs.fourTargetLayout,
              [method]: !prefs.fourTargetLayout[method],
            },
          }),
      }))}
    >
      <p>
        Gaze and small screens always use up to four targets, including Back.
        On larger screens, turn this off to see a full letter group at once.
      </p>
    </Panel>
  );
}
