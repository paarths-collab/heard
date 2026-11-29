import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { switchHub, type SwitchStatus } from "../../../accessibility/serial/switchHub";
import {
  connectArduinoSwitch,
  disconnectArduinoSwitch,
  webSerialAvailable,
} from "../../../accessibility/serial/webSerial";
import { Panel, usePage, usePreferenceChange } from "./Panel";

export function useSwitchStatus(): SwitchStatus {
  const [status, setStatus] = useState(switchHub.getStatus());
  useEffect(() => switchHub.onStatus(setStatus), []);
  return status;
}

export function switchStatusText(status: SwitchStatus): string {
  if (status.error) return status.error;
  if (status.source === "arduino")
    return status.ready ? "Arduino switch connected." : "Connecting to the Arduino switch…";
  if (status.source === "emulator") return "The Hardware Lab emulator is acting as the switch.";
  return "No switch connected.";
}

/**
 * Connect the open-hardware switch box (firmware/heard-switch) over USB.
 * SELECT works with switch scanning; HELP says the help phrase.
 */
export function ArduinoSwitch() {
  const { prefs } = usePage();
  const change = usePreferenceChange();
  const navigate = useNavigate();
  const status = useSwitchStatus();
  const connected = status.source === "arduino";
  return (
    <Panel
      title="Arduino switch"
      busy={change.busy}
      notice={change.notice}
      actions={[
        {
          label: connected ? "Disconnect switch" : "Connect switch",
          disabled: !connected && !webSerialAvailable(),
          run: () => void (connected ? disconnectArduinoSwitch() : connectArduinoSwitch()),
        },
        {
          label: prefs.inputMethod === "switch" ? "Switch scanning is on" : "Use Switch scanning",
          disabled: prefs.inputMethod === "switch",
          run: () => change.save({ inputMethod: "switch" }),
        },
        { label: "Open Hardware Lab", run: () => navigate("/hardware-lab") },
      ]}
    >
      <p role="status">{switchStatusText(status)}</p>
      <p>
        A $10 open-hardware switch box: an Arduino Uno with a big <strong>Select</strong> button, an
        optional <strong>Next</strong> button and a red <strong>Help</strong> button (hold one second).
        Plug it in by USB and choose Connect switch. Build guide: <code>firmware/README.md</code>.
      </p>
      {!webSerialAvailable() && <p>Connecting a USB switch needs Chrome on a computer.</p>}
    </Panel>
  );
}
