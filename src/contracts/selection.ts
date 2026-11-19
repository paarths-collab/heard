import type { ComponentType } from "react";
import type { Listener, Unsubscribe } from "./common";

/** How the Communicator is controlling the interface (spec §4). */
export type InputMethod = "pointer" | "head" | "gaze" | "switch";

/** A group of selectable targets, such as the Home "Replies" row (spec §3). */
export interface Section {
  /** Unique section ID. */
  id: string;
  /** Accessible name announced and shown in section selectors. */
  label: string;
}

/** One selectable element. Every interactive tile registers as a target. */
export interface SelectableTarget {
  /** Unique target ID. */
  id: string;
  /** ID of the {@link Section} this target belongs to. */
  sectionId: string;
  /** Accessible name. */
  label: string;
  /** Disabled targets can be focused but never activated. */
  disabled?: boolean;
  /**
   * Runs the target's action. Called only by the controller after a
   * confirmed selection, never directly by an input adapter.
   */
  onActivate(method: InputMethod): void;
  /** Current on-screen bounds, used by pointer and gaze hit-testing. */
  getRect?(): DOMRect | null;
}

/** Direction for {@link SelectionController.moveFocus}. */
export type FocusDirection = "next" | "prev";

/** Snapshot of the controller, published on every change. */
export interface SelectionState {
  /**
   * `"section"` while choosing a section (two-stage navigation),
   * `"target"` while choosing inside {@link activeSectionId}.
   */
  level: "section" | "target";
  /** Section currently highlighted or entered, if any. */
  activeSectionId: string | null;
  /** Target currently focused, if any. */
  focusedTargetId: string | null;
  /** Target a dwell is building on, if any. */
  dwellTargetId: string | null;
  /** Dwell progress from 0 to 1. 0 when no dwell is in progress. */
  dwellProgress: number;
  /** True while the post-activation cooldown blocks confirms. */
  coolingDown: boolean;
}

/**
 * The single place where selections happen (spec §12). Input adapters move
 * focus and request confirmation; only {@link confirm} activates a target.
 * Speech for an AI suggestion may only follow an activation from here.
 */
export interface SelectionController {
  /** Add a section. Returns a function that removes it. */
  registerSection(section: Section): Unsubscribe;
  /** Remove a section and forget focus inside it. */
  unregisterSection(sectionId: string): void;
  /** Add a target. Returns a function that removes it. */
  registerTarget(target: SelectableTarget): Unsubscribe;
  /** Remove a target; cancels any dwell on it. */
  unregisterTarget(targetId: string): void;
  /** Registered sections in registration order. */
  getSections(): readonly Section[];
  /** Registered targets in registration order, optionally for one section. */
  getTargets(sectionId?: string): readonly SelectableTarget[];
  /** Focus a target directly (pointer and gaze hit-testing). Cancels any dwell. */
  focus(targetId: string | null): void;
  /** Move focus one step among sections or targets, depending on {@link SelectionState.level}. */
  moveFocus(direction: FocusDirection): void;
  /** Enter a section (or the highlighted one) so focus moves among its targets. */
  enterSection(sectionId?: string): void;
  /** Return to section-level navigation. */
  exitSection(): void;
  /**
   * Start building selection progress on a target (default: the focused one).
   * Progress runs from 0 to 1 over `durationMs`; on reaching 1 the controller
   * calls {@link confirm} with `method`.
   */
  beginDwell(durationMs: number, method: InputMethod, targetId?: string): void;
  /** Stop any dwell and reset progress to 0. Call on leave or tracking loss. */
  cancelDwell(): void;
  /**
   * Confirm the current selection: activates the focused target, or enters
   * the highlighted section at section level. Ignored during cooldown or for
   * disabled targets. Returns true if something was activated or entered.
   */
  confirm(method: InputMethod): boolean;
  /** Milliseconds after an activation during which confirms are ignored. */
  readonly cooldownMs: number;
  /** Change the cooldown length. */
  setCooldownMs(ms: number): void;
  /** Current state snapshot. */
  getState(): SelectionState;
  /** Receive the state now and after every change. */
  subscribe(listener: Listener<SelectionState>): Unsubscribe;
}

/** Lifecycle status of an input adapter. */
export type InputAdapterStatus =
  "idle" | "calibrating" | "tracking" | "lost" | "error";

/** Outcome reported by an adapter's calibration screen. */
export interface CalibrationResult {
  /** True only when calibration was measured and passed. Never assumed. */
  ok: boolean;
  /** Measured accuracy, when the method measures one (for example gaze validation). */
  accuracy?: number;
  /** Human-readable reason when `ok` is false. */
  message?: string;
}

/** Props passed to an adapter's calibration component. */
export interface CalibrationProps {
  /** Adapter being calibrated. */
  adapter: InputAdapter;
  /** Call once calibration has finished, passed or failed. */
  onComplete(result: CalibrationResult): void;
  /** Call if the user abandons calibration. */
  onCancel(): void;
}

/**
 * One way of driving the {@link SelectionController}: pointer dwell, head
 * movement, webcam gaze or switch scanning (spec §4). Only one adapter is
 * active at a time.
 */
export interface InputAdapter {
  /** Stable adapter ID. */
  readonly id: string;
  /** Input method this adapter implements. */
  readonly method: InputMethod;
  /** Name shown in Settings. */
  readonly label: string;
  /** Current status. */
  readonly status: InputAdapterStatus;
  /** Begin driving `controller`. Resolves once running or rejects on failure. */
  start(controller: SelectionController): Promise<void>;
  /** Stop and release any camera or listeners. Safe to call when idle. */
  stop(): void;
  /** Receive the status now and after every change. */
  onStatusChange(listener: Listener<InputAdapterStatus>): Unsubscribe;
  /** Calibration screen, for methods that need one (head, gaze). */
  readonly CalibrationComponent?: ComponentType<CalibrationProps>;
}
