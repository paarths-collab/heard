import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PropsWithChildren,
  type ReactNode,
} from "react";
import { SelectableTile, useSection } from "../../../accessibility/components";
import type { ElementTarget } from "../../../accessibility/pointer/PointerDwellAdapter";
import type { LocalPreferences } from "../../../contracts";
import { useServices } from "../../services/ServicesProvider";
import styles from "./settings.module.css";

export interface Action {
  label: string;
  id?: string;
  run(): void;
  disabled?: boolean;
}

interface PageOptions {
  prefs: LocalPreferences;
  leave: Action;
  advance?: Action;
}

const PageContext = createContext<PageOptions | null>(null);

export function usePage() {
  const page = useContext(PageContext);
  if (!page) throw new Error("Missing settings page.");
  return page;
}

/** The active adapter owns hands-free input. A helper can still click a registered tile. */
export function HelperControls({
  pointer,
  children,
}: PropsWithChildren<{ pointer: boolean }>) {
  const { selection } = useServices();
  return (
    <div
      role="presentation"
      onClick={(event) => {
        if (
          pointer ||
          event.defaultPrevented ||
          !(event.target instanceof Node)
        )
          return;
        const node = event.target;
        const target = selection
          .getTargets()
          .find((item) =>
            (item as Partial<ElementTarget>).getElement?.()?.contains(node),
          );
        if (target) {
          selection.focus(target.id);
          selection.confirm("pointer");
        }
      }}
    >
      {children}
    </div>
  );
}

export function Page({
  title,
  eyebrow,
  prefs,
  leave,
  advance,
  children,
}: PropsWithChildren<PageOptions & { title: string; eyebrow?: string }>) {
  return (
    <PageContext.Provider value={{ prefs, leave, advance }}>
      <HelperControls pointer={prefs.inputMethod === "pointer"}>
        <article className={styles.screen}>
          {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
          <h1>{title}</h1>
          {children}
        </article>
      </HelperControls>
    </PageContext.Provider>
  );
}

export function useOperation() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function run(operation: () => Promise<void>, failure: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    try {
      await operation();
    } catch {
      if (mounted.current) setNotice(failure);
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return { busy, notice, run };
}

export function usePreferenceChange() {
  const { preferences } = useServices();
  const operation = useOperation();
  return {
    ...operation,
    save: (patch: Partial<LocalPreferences>) =>
      operation.run(async () => {
        await preferences.update(patch);
      }, "Could not save this setting. Try again."),
  };
}

export function Panel({
  title,
  actions = [],
  children,
  back,
  busy,
  notice,
  hideNavigation,
}: {
  title: string;
  actions?: Action[];
  children?: ReactNode;
  back?: Action;
  busy?: boolean;
  notice?: string;
  hideNavigation?: boolean;
}) {
  const { prefs, leave, advance } = usePage();
  const { selection } = useServices();
  const id = "settings-" + title;
  const { focused, backFocused } = useSection({ id, label: title });
  const [page, setPage] = useState(0);
  const items =
    advance && !back && !hideNavigation ? [...actions, advance] : actions;
  const exit = !hideNavigation && (back ?? leave);
  const compact = prefs.inputMethod === "gaze";
  const paged = compact && items.length + Number(Boolean(exit)) > 4;
  const size = exit ? 2 : 3;
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = page % pages;
  const visible = paged
    ? items.slice(current * size, (current + 1) * size)
    : [...items];
  if (paged)
    visible.push({
      label: "More options",
      run: () => setPage((current + 1) % pages),
    });
  if (exit) visible.push(exit);

  useLayoutEffect(() => {
    selection.enterSection(id);
  }, [id, current, selection, prefs.inputMethod]);

  useEffect(() => {
    if (prefs.inputMethod !== "switch" && prefs.inputMethod !== "head") return;
    let previous: string | null = null;
    return selection.subscribe(({ focusedTargetId }) => {
      if (focusedTargetId && previous !== focusedTargetId) {
        const target = selection
          .getTargets()
          .find((item) => item.id === focusedTargetId);
        (target as Partial<ElementTarget> | undefined)
          ?.getElement?.()
          ?.scrollIntoView?.({ block: "nearest" });
      }
      previous = focusedTargetId;
    });
  }, [selection, prefs.inputMethod]);

  return (
    <section
      className={styles.panel}
      data-gaze={compact}
      data-focused={focused}
      aria-label={title}
    >
      <h2>{title}</h2>
      <div className={styles.description}>{children}</div>
      <div className={styles.grid} data-gaze={compact} key={title + current}>
        {visible.map(({ label, id: actionId = label, run, disabled }) => (
          <SelectableTile
            key={actionId}
            id={id + "/" + actionId}
            sectionId={id}
            label={label}
            onActivate={run}
            disabled={busy || disabled}
          />
        ))}
      </div>
      <div className={styles.status} role="status">
        {notice ||
          (backFocused && prefs.inputMethod === "switch"
            ? "Back to sections"
            : "")}
      </div>
    </section>
  );
}
