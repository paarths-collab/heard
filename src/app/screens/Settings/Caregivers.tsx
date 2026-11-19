import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { AddCaregiver, CaregiverList } from "../../../firebase/pairing";
import { SelectionController } from "../../../accessibility/controller/SelectionController";
import { ServicesContext, useServices } from "../../services/ServicesProvider";
import { Panel, usePage, type Action } from "./Panel";
import styles from "./settings.module.css";

export function Caregivers({ invite }: { invite: boolean }) {
  const { prefs } = usePage();
  const content = invite ? <AddCaregiver /> : <CaregiverList />;
  if (prefs.inputMethod === "gaze")
    return <GazeCaregivers>{content}</GazeCaregivers>;
  return <Panel title="Caregiver access">{content}</Panel>;
}

/** Pairing owns its actions. Project them into the same 2×2 grid as gaze navigation. */
function GazeCaregivers({ children }: { children: React.ReactNode }) {
  const services = useServices();
  const local = useMemo(
    () => ({ ...services, selection: new SelectionController() }),
    [services],
  );
  const host = useRef<HTMLDivElement>(null);
  const [actions, setActions] = useState<Action[]>([]);
  useLayoutEffect(() => {
    const sync = () =>
      setActions(
        local.selection.getTargets().map((target) => ({
          label: target.label,
          disabled: target.disabled,
          run() {
            local.selection.enterSection(target.sectionId);
            local.selection.focus(target.id);
            local.selection.confirm("gaze");
          },
        })),
      );
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(host.current!, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-disabled", "aria-label"],
    });
    return () => observer.disconnect();
  }, [local]);
  return (
    <Panel title="Caregiver access" actions={actions}>
      <div ref={host} className={styles.caregivers}>
        <ServicesContext.Provider value={local}>
          {children}
        </ServicesContext.Provider>
      </div>
    </Panel>
  );
}
