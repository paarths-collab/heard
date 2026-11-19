import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ServicesProvider } from "../../../app/services/ServicesProvider";
import { InMemoryPreferencesRepo } from "../../../contracts/fakes";
import "../../../app/theme/tokens.css";
import { SelectionDemo } from "./SelectionDemo";

const inputMethod =
  new URLSearchParams(location.search).get("input") === "switch"
    ? "switch"
    : "pointer";
const preferences = new InMemoryPreferencesRepo({ inputMethod });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ServicesProvider services={{ preferences }}>
      <SelectionDemo initialMethod={inputMethod} />
    </ServicesProvider>
  </StrictMode>,
);
