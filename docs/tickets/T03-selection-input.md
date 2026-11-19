# T03 — Selection controller, pointer dwell, switch scanning

| Owner | Depends on | Phase | Branch |
|---|---|---|---|
| Codex | T01 | Build | `t03-selection-input` |

## Goal

One central selection controller that every input method drives, plus the two simplest input methods: pointer dwell (covers mouse and hardware eye trackers) and single-switch scanning.

## Read first

- `docs/SPEC.md` §3 (Home structure, two-stage navigation), §4.1, §4.4, camera resource rule, §12 (central selection controller), amendment A2
- `src/contracts/selection.ts`

## Scope

`src/accessibility/controller/**`, `src/accessibility/pointer/**`, `src/accessibility/switch/**`, `src/accessibility/components/**`, `src/accessibility/registry.ts`, `src/app/services/ServicesProvider.tsx` (one-line registration).

## Requirements

1. `SelectionController` implementation of the contract:
   - Sections and targets register and unregister as screens mount and unmount.
   - Two-stage navigation: section first, then target, for head, switch and gaze.
   - Only `confirm()` activates a target. After activation a cooldown (default 600 ms) blocks further confirms.
   - Publishes state: active section, focused target, dwell progress 0–1.
   - Exactly one input adapter active at a time; starting one stops the other.
2. React helpers:
   - `useSelectable({ id, sectionId, label, onActivate, disabled })` registers a target and returns ref plus state.
   - `<SelectableTile>`: large tile with focus ring and circular dwell-progress indicator. Positions never shift while dwell is in progress.
   - `useSection({ id, label })`.
3. Pointer dwell adapter:
   - Hit-tests pointer position against registered targets.
   - Default dwell 1500 ms, configurable 800–3000 ms. Leaving the target resets progress.
   - Ordinary mouse click also activates (for judges and caregivers).
4. Switch scanning adapter:
   - Auto-highlights sections, then targets inside the chosen section, with a final "Back" step.
   - Space or Enter confirms. Default interval 1500 ms, configurable 800–3000 ms.
   - Works with no mouse at all.
5. Register both adapters in `src/accessibility/registry.ts`.

## Acceptance criteria

- [ ] Unit tests with fake timers: dwell completes, dwell resets on leave, cooldown blocks double activation, scanning cycles and confirms, switching adapters stops the previous one.
- [ ] Demo page or story shows 3 sections of 4 tiles operated by pointer dwell and by keyboard Space scanning.
- [ ] No target activates without `confirm()`.

## Out of scope

Head and gaze adapters (T19, T20). Screen content (T08).
