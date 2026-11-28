import { useLocation, useNavigate, useParams } from "react-router-dom";
import { inputAdaptersFor } from "../../../accessibility/registry";
import { useServices } from "../../services/ServicesProvider";
import { useKeyboardPreferences } from "../Keyboard/useKeyboardPreferences";
import { HelperControls, Page, Panel, useOperation } from "../Settings/Panel";

export default function Calibrate() {
  const { method } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { preferences } = useServices();
  const prefs = useKeyboardPreferences();
  const op = useOperation();
  if (!prefs)
    return (
      <>
        <h1>Calibrate</h1>
        <p role="status">Opening calibration…</p>
      </>
    );
  const inputAdapters = inputAdaptersFor(preferences);
  const adapter = inputAdapters.find((item) => item.method === method);
  const Calibration = adapter?.CalibrationComponent;
  const back = () =>
    navigate(
      location.state?.fromSetup === true
        ? "/setup?step=Input+method"
        : "/settings?section=Input+method",
      { replace: true },
    );
  if (!adapter || !Calibration || adapter.method !== prefs.inputMethod) {
    const selectable = adapter && Calibration;
    return (
      <Page
        title="Calibrate"
        prefs={prefs}
        leave={{ label: "Input method", run: back }}
      >
        <Panel
          title={selectable ? adapter.label : "Calibration unavailable"}
          busy={op.busy}
          notice={op.notice}
          actions={
            selectable
              ? [
                  {
                    label: "Use this input method",
                    run: () =>
                      op.run(async () => {
                        const previousMethod = prefs.inputMethod;
                        await preferences.update({
                          inputMethod: adapter.method,
                        });
                        navigate(location.pathname, {
                          replace: true,
                          state: { ...location.state, previousMethod },
                        });
                      }, "Could not switch input methods. Try again."),
                  },
                ]
              : []
          }
        >
          <p>
            {selectable
              ? "Switch to this method to open its calibration."
              : "Head control and webcam gaze support calibration."}
          </p>
        </Panel>
      </Page>
    );
  }

  const cancel = () =>
    op.run(async () => {
      const previous = inputAdapters.find(
        (item) => item.method === location.state?.previousMethod,
      );
      if (previous && previous.method !== prefs.inputMethod)
        await preferences.update({ inputMethod: previous.method });
      back();
    }, "Could not restore the previous input method. Try Cancel again.");

  const component = (
    <Calibration
      adapter={adapter}
      onCancel={cancel}
      onComplete={(result) => {
        // Head calibration displays failures with retry/cancel controls; gaze reports a chosen fallback.
        if (result.ok || method === "gaze") back();
      }}
    />
  );
  return (
    <>
      {op.notice && <p role="alert">{op.notice}</p>}
      {method === "head" ? (
        <HelperControls pointer={false}>{component}</HelperControls>
      ) : (
        component
      )}
    </>
  );
}
