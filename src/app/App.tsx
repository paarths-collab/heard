import { useLayoutEffect } from "react";
import { listeningSessionFor } from "../listening";
import { useServices } from "./services/ServicesProvider";
import { Route, Routes, useLocation } from "react-router-dom";
import Setup from "./screens/Setup";
import Home from "./screens/Home";
import Keyboard from "./screens/Keyboard";
import PhraseLibrary from "./screens/PhraseLibrary";
import Caregiver from "./screens/Caregiver";
import Settings from "./screens/Settings";
import AIDashboard from "./screens/AIDashboard";
import Pair from "./screens/Pair";
import Calibrate from "./screens/Calibrate";
import GazeLab from "./screens/GazeLab";
import HardwareLab from "./screens/HardwareLab";
import { SwitchBridge } from "./components/SwitchBridge";
import { NavBar } from "./components/NavBar";
import { AutoUpdate } from "./pwa/AutoUpdate";

export default function App() {
  const { pathname } = useLocation();
  const session = listeningSessionFor(useServices());
  useLayoutEffect(() => {
    if (!["/", "/keyboard", "/phrases"].includes(pathname) && session.active)
      session.stop();
  }, [pathname, session]);
  return (
    <main>
      <NavBar />
      <SwitchBridge />
      <AutoUpdate />
      <Routes>
        <Route path="/setup" element={<Setup />} />
        <Route path="/" element={<Home />} />
        <Route path="/keyboard" element={<Keyboard />} />
        <Route path="/phrases" element={<PhraseLibrary />} />
        <Route path="/caregiver" element={<Caregiver />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/ai" element={<AIDashboard />} />
        <Route path="/pair" element={<Pair />} />
        <Route path="/calibrate/:method" element={<Calibrate />} />
        <Route path="/gaze-lab" element={<GazeLab />} />
        <Route path="/hardware-lab" element={<HardwareLab />} />
      </Routes>
    </main>
  );
}
