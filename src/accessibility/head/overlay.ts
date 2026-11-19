import type { InputAdapterStatus } from "../../contracts";
import type { BlendshapeScores, HeadSnapshot } from "./gestures";
import styles from "./head.module.css";

const SVG = "http://www.w3.org/2000/svg";
const RADIUS = 26;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const css = (name: string) => styles[name] ?? "";

const STATUS_TEXT: Record<InputAdapterStatus, string> = {
  idle: "Head control off",
  calibrating: "Head control calibrating",
  tracking: "Head control on",
  lost: "Face not found",
  error: "Head control unavailable",
};

/** Fixed status badge with the selection progress ring and an optional debug readout. */
export class HeadOverlay {
  private readonly root = document.createElement("div");
  private readonly value = document.createElementNS(SVG, "circle");
  private readonly status = document.createElement("span");
  private readonly debug = document.createElement("pre");
  private lastStatus?: InputAdapterStatus;

  constructor() {
    this.root.className = css("overlay");
    this.root.dataset.headOverlay = "";

    const ring = document.createElementNS(SVG, "svg");
    ring.setAttribute("class", css("ring"));
    ring.setAttribute("viewBox", "0 0 64 64");
    ring.setAttribute("aria-hidden", "true");
    const track = document.createElementNS(SVG, "circle");
    for (const circle of [track, this.value]) {
      circle.setAttribute("cx", "32");
      circle.setAttribute("cy", "32");
      circle.setAttribute("r", String(RADIUS));
    }
    track.setAttribute("class", css("ringTrack"));
    this.value.setAttribute("class", css("ringValue"));
    this.value.setAttribute("stroke-dasharray", String(CIRCUMFERENCE));
    ring.append(track, this.value);

    this.status.className = css("status");
    this.status.setAttribute("role", "status");
    this.debug.className = css("debug");
    this.debug.hidden = true;
    this.root.append(ring, this.status, this.debug);
    this.render("idle", undefined);
  }

  mount() {
    if (!this.root.isConnected) document.body.append(this.root);
  }

  unmount() {
    this.root.remove();
  }

  setDebug(visible: boolean) {
    this.debug.hidden = !visible;
  }

  render(
    status: InputAdapterStatus,
    snapshot: Readonly<HeadSnapshot> | undefined,
    scores?: BlendshapeScores,
  ) {
    if (status !== this.lastStatus) {
      this.lastStatus = status;
      this.root.dataset.status = status;
      this.status.textContent = STATUS_TEXT[status];
    }
    const progress =
      status === "tracking" ? (snapshot?.selectProgress ?? 0) : 0;
    this.value.setAttribute(
      "stroke-dashoffset",
      String(CIRCUMFERENCE * (1 - Math.min(1, progress))),
    );
    if (!this.debug.hidden && snapshot) {
      const raw = (name: string) => (scores?.[name] ?? 0).toFixed(2);
      this.debug.textContent = [
        `yaw   ${snapshot.yawOffset.toFixed(1)} deg`,
        `left  ${snapshot.left.toFixed(2)}`,
        `right ${snapshot.right.toFixed(2)}`,
        `gest  ${snapshot.gesture.toFixed(2)}`,
        `sel   ${progress.toFixed(2)}`,
        `jawOpen ${raw("jawOpen")}  browInnerUp ${raw("browInnerUp")}`,
        `blink L ${raw("eyeBlinkLeft")}  R ${raw("eyeBlinkRight")}`,
      ].join("\n");
    }
  }
}
