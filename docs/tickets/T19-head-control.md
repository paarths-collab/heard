# T19 — Head control (MediaPipe)

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Claude | T03 | Build | `t19-head-control` |

## Goal

Hands-free control by head turns for focus and a separate facial gesture for selection, running locally on the webcam.

## Read first

- `docs/SPEC.md` §4.2, camera resource rule, amendment A3
- MediaPipe Face Landmarker web guide (`@mediapipe/tasks-vision`)

## Scope

`src/accessibility/head/**`, `src/accessibility/registry.ts` (one entry).

## Requirements

1. Face Landmarker in `VIDEO` running mode with `outputFaceBlendshapes` and `outputFacialTransformationMatrixes`; WASM and model loaded from `public/mediapipe/` (self-hosted, for offline). Process at about 15–30 frames per second.
2. Head yaw from the transformation matrix; selection gestures from blendshapes (`jawOpen`, brow scores, eye blink scores).
3. Calibration component (registered for `/calibrate/head`):
   - Neutral pose for 3 seconds.
   - Comfortable left turn and right turn.
   - Sample of the chosen selection gesture.
   - Store thresholds in local preferences.
4. Gesture state machine per A3:
   - Left or right: cross threshold, hold 150 ms, return past a lower hysteresis threshold before the next gesture counts. One gesture moves focus one step.
   - Select: chosen gesture held for the configured time (default 600 ms) with a visible progress ring; calls `controller.confirm("head")`.
   - Neutral-dwell select only when that option is chosen (default 2.5 s).
   - Tracking lost: cancel any partial gesture; status `lost`; nothing activates.
5. Two-stage navigation through the controller (section, then tile).
6. Sensitivity setting scales thresholds.
7. `stop()` releases the camera. Starting head mode stops gaze mode (controller rule).
8. Debug overlay toggle showing yaw and gesture scores.

## Acceptance criteria

- [ ] Unit tests feed recorded sequences (JSON fixtures of yaw and blendshape values) into the state machine: single step per gesture, no selection from returning to neutral, cancel on tracking loss.
- [ ] Spec test A manually: select and speak a phrase using head control only (note lighting and any failures in PR).
- [ ] Spec test L: covering the camera mid-gesture never activates a tile.

## Out of scope

Gaze estimation (T20). Emotion recognition (non-goal).
