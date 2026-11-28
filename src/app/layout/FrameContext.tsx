import { createContext, useContext } from "react";

/** Patient screens expose one panel at a time, including its navigation. */
export const FrameContext = createContext(false);
export const useFrame = () => useContext(FrameContext);
