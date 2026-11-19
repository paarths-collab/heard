# T20 — Webcam gaze with WebGazer (stretch)

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Codex | T03 | Build | `t20-webgazer` |

## Goal

Experimental eye-gaze selection of four large screen regions using an ordinary webcam. Cut first if the schedule slips.

## Read first

- `docs/SPEC.md` §4.3, camera resource rule, §14, amendments A2, A7
- WebGazer top-level API wiki: `begin`, `recordScreenPosition`, `setGazeListener`, `applyKalmanFilter`, `saveDataAcrossSessions`, `removeMouseEventListeners`, `showVideo`, `showPredictionPoints`, `pause`, `resume`, `end`, `clearData`

## Scope

`src/accessibility/gaze/**`, `src/accessibility/registry.ts` (one entry).

## Requirements

1. Load `webgazer` lazily only when gaze mode is chosen.
2. Configuration per A7: `saveDataAcrossSessions(false)` unless opted in, `removeMouseEventListeners()` right after `begin()`, `applyKalmanFilter(true)`, hide video, face overlay, feedback box and prediction points outside calibration or debug.
3. Calibration component (`/calibrate/gaze`):
   - Nine points, one large target at a time.
   - Settle about 800 ms, then call `recordScreenPosition(x, y, "click")` about 10 times per second for about 1.5 seconds per point.
   - A helper may start it; the user only looks.
4. Validation: four separate targets, one per screen quadrant. For each, collect predictions for about 2 seconds. Record median pixel error and the share of predictions in the correct quadrant. Pass if at least 80% (configurable). Show the measured numbers.
5. Validation fails: gaze mode stays disabled; offer head control, external eye tracker, or switch scanning.
6. Selection: map predictions to four quadrants with hysteresis; dwell through the controller; changing quadrant or null prediction cancels.
7. Works only with the four-target layout (A2).
8. `pause()` when the communication screen is hidden; `end()` when switching to head mode.
9. Keep WebGazer copyright and licence notices; confirm it is listed in `THIRD_PARTY_NOTICES.md`.

## Acceptance criteria

- [ ] Unit tests for quadrant mapping, hysteresis, validation scoring with synthetic predictions.
- [ ] Manual: calibration plus validation result recorded in PR, pass or fail, with lighting conditions. Never describe it as working without a passed validation (spec test K).

## Out of scope

Fine-grained gaze typing on small keys.
