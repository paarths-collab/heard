import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../../firebase";
import { useKeyboardPreferences } from "../Keyboard/useKeyboardPreferences";
import { Page } from "../Settings/Panel";
import { setupSteps, Topic } from "../Settings/Topics";

export default function Setup() {
  const prefs = useKeyboardPreferences();
  const { user, loading } = useAuth();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  if (!prefs || loading)
    return (
      <>
        <h1>Setup</h1>
        <p role="status">Opening setup…</p>
      </>
    );
  const requested = setupSteps.findIndex((item) => item === params.get("step"));
  const index =
    user && user.uid === prefs.profileId ? Math.max(0, requested) : 0;
  const step = setupSteps[index]!;
  const last = index === setupSteps.length - 1;
  function next() {
    if (last) navigate("/", { replace: true });
    else setParams({ step: setupSteps[index + 1]! }, { replace: true });
  }
  return (
    <Page
      key={step}
      title="Setup"
      eyebrow={`Step ${index + 1} of ${setupSteps.length}`}
      prefs={prefs}
      advance={{ label: last ? "Finish setup" : "Continue", run: next }}
      leave={{ label: "Skip", run: next }}
    >
      <Topic topic={step} setup next={next} />
    </Page>
  );
}
