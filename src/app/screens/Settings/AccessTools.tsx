import { useState } from "react";
import { Panel, usePreferenceChange } from "./Panel";

export type Platform = "mac" | "windows" | "chromeos" | "ipad" | "android" | "linux";

interface Tool {
  name: string;
  steps: string;
}

/**
 * Free tools that move the pointer or act as a switch. Heard needs no changes
 * for them: pointer dwell selects whatever the pointer rests on, and switch
 * scanning accepts any key press. Menu names vary between system versions.
 */
export const accessTools: Record<Platform, { label: string; tools: Tool[]; method: "pointer" | "switch" }> = {
  mac: {
    label: "Mac",
    method: "pointer",
    tools: [
      {
        name: "Head Pointer (built in)",
        steps:
          "System Settings, Accessibility, Pointer Control: turn on Head pointer. The camera moves the pointer as you move your head.",
      },
    ],
  },
  windows: {
    label: "Windows laptop",
    method: "pointer",
    tools: [
      {
        name: "Camera Mouse (free)",
        steps: "Install Camera Mouse. It moves the pointer with head movement from the webcam.",
      },
      {
        name: "Enable Viacam (free, open source)",
        steps: "Install Enable Viacam (eViacam) for webcam head control of the pointer.",
      },
      {
        name: "Windows Eye Control (built in)",
        steps: "Settings, Accessibility, Eye control. Needs a supported eye tracker.",
      },
    ],
  },
  chromeos: {
    label: "Chromebook",
    method: "pointer",
    tools: [
      {
        name: "Face control (built in)",
        steps: "Settings, Accessibility: turn on Face control to move the pointer with your face.",
      },
    ],
  },
  ipad: {
    label: "iPad or iPhone",
    method: "pointer",
    tools: [
      {
        name: "Eye Tracking (built in, iOS 18 and later)",
        steps:
          "Settings, Accessibility, Eye Tracking. Uses the front camera. On-device AI needs desktop Chrome; on iPad, use cloud replies with permission.",
      },
    ],
  },
  android: {
    label: "Android",
    method: "switch",
    tools: [
      {
        name: "Camera Switches (built in)",
        steps:
          "Settings, Accessibility, Switch Access, Camera Switches. Map a face gesture to a key, then choose Switch scanning in Heard.",
      },
      {
        name: "Project Gameface (free, open source)",
        steps: "Google's face-controlled pointer for Android and Windows.",
      },
    ],
  },
  linux: {
    label: "Linux",
    method: "pointer",
    tools: [
      {
        name: "Enable Viacam (free, open source)",
        steps: "Install Enable Viacam (eViacam) for webcam head control of the pointer.",
      },
    ],
  },
};

/** Best guess of this device, from the browser's own report. */
export function detectPlatform(
  agent = typeof navigator === "undefined" ? "" : navigator.userAgent,
  touchPoints = typeof navigator === "undefined" ? 0 : navigator.maxTouchPoints,
): Platform {
  if (/CrOS/.test(agent)) return "chromeos";
  if (/Android/.test(agent)) return "android";
  if (/iPhone|iPad/.test(agent) || (/Macintosh/.test(agent) && touchPoints > 1)) return "ipad";
  if (/Macintosh|Mac OS X/.test(agent)) return "mac";
  if (/Windows/.test(agent)) return "windows";
  return "linux";
}

const methodLabel = { pointer: "Pointer dwell", switch: "Switch scanning" } as const;

export function AccessTools() {
  const change = usePreferenceChange();
  const [page, setPage] = useState<"tools" | "devices" | "test">("tools");
  const [platform, setPlatform] = useState<Platform>(() => detectPlatform());
  const [tested, setTested] = useState(false);
  const entry = accessTools[platform];
  const common = { busy: change.busy, notice: change.notice };

  if (page === "test")
    return (
      <Panel
        title="Test your pointer"
        {...common}
        back={{ label: "Back", run: () => setPage("tools") }}
        actions={[{ label: tested ? "Selected. It works" : "Hold here to test", run: () => setTested(true) }]}
      >
        <p role="status">
          {tested
            ? "Your pointer selected this tile. Heard will work the same way on every screen."
            : "Rest the pointer on the tile until the ring fills. Nothing is spoken."}
        </p>
      </Panel>
    );

  if (page === "devices")
    return (
      <Panel
        title="Choose a device"
        {...common}
        back={{ label: "Back", run: () => setPage("tools") }}
        actions={(Object.keys(accessTools) as Platform[]).map((key) => ({
          label: accessTools[key].label,
          run: () => {
            setPlatform(key);
            setPage("tools");
          },
        }))}
      />
    );

  return (
    <Panel
      title="Free access tools"
      {...common}
      actions={[
        {
          label: `Use ${methodLabel[entry.method]}`,
          run: () => change.save({ inputMethod: entry.method }),
        },
        { label: "Test your pointer", run: () => { setTested(false); setPage("test"); } },
        { label: "Other devices", run: () => setPage("devices") },
      ]}
    >
      <p>
        Heard works with free tools that move the pointer or act as a switch. For{" "}
        <strong>{entry.label}</strong>:
      </p>
      <ul>
        {entry.tools.map((tool) => (
          <li key={tool.name}>
            <strong>{tool.name}.</strong> {tool.steps}
          </li>
        ))}
      </ul>
      <p>
        Then choose <strong>{methodLabel[entry.method]}</strong> in Heard. Built in, with no install: head
        control, switch scanning and webcam eye tracking (experimental), all on this device.
      </p>
    </Panel>
  );
}
