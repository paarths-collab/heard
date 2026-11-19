import { Route, Routes } from "react-router-dom";
import Setup from "./screens/Setup";
import Home from "./screens/Home";
import Keyboard from "./screens/Keyboard";
import PhraseLibrary from "./screens/PhraseLibrary";
import Caregiver from "./screens/Caregiver";
import Settings from "./screens/Settings";
import AIDashboard from "./screens/AIDashboard";
import Pair from "./screens/Pair";
import Calibrate from "./screens/Calibrate";

export default function App() {
  return (
    <main>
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
      </Routes>
    </main>
  );
}
