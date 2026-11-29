import Client from "../client";

export const dynamicParams = false;

export function generateStaticParams() {
  return [
    [], ["setup"], ["keyboard"], ["phrases"], ["caregiver"], ["settings"],
    ["ai"], ["pair"], ["calibrate", "head"], ["calibrate", "gaze"],
    ["calibrate", "pointer"], ["calibrate", "switch"], ["gaze-lab"], ["hardware-lab"],
  ].map((slug) => ({ slug }));
}

export default function Page() {
  return <Client />;
}
