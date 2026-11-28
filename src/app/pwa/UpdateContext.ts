import { createContext } from "react";

/** Updates are offered in Settings, outside the patient's current four targets. */
export const AppUpdateContext = createContext<(() => void) | null>(null);
