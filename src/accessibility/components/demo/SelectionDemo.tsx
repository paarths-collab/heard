import { useState } from "react";
import { useServices } from "../../../app/services/ServicesProvider";
import type { InputMethod } from "../../../contracts";
import { SelectableTile, useSection } from "../index";
import styles from "./demo.module.css";

const sections = [
  {
    id: "replies",
    label: "Replies",
    tiles: ["Yes", "No", "Maybe", "Thank you"],
  },
  {
    id: "essentials",
    label: "Essentials",
    tiles: ["Water", "Help", "Rest", "Adjust my pillow"],
  },
  {
    id: "actions",
    label: "Actions",
    tiles: ["Use pointer dwell", "Use switch scanning", "Ask again", "Clear"],
  },
];

type DemoMethod = "pointer" | "switch";

function DemoSection({
  section,
  method,
  select,
}: {
  section: (typeof sections)[number];
  method: DemoMethod;
  select(label: string, input: InputMethod): void;
}) {
  const { focused, backFocused } = useSection(section);
  return (
    <section
      className={styles.section}
      aria-labelledby={section.id}
      data-focused={focused}
    >
      <h2 id={section.id}>
        {section.label}
        {method === "switch" && backFocused && (
          <span className={styles.back}>Back</span>
        )}
      </h2>
      <div className={styles.tiles}>
        {section.tiles.map((label) => (
          <SelectableTile
            key={label}
            id={label}
            sectionId={section.id}
            label={label}
            onActivate={(input) => select(label, input)}
          />
        ))}
      </div>
    </section>
  );
}

export function SelectionDemo({
  initialMethod = "pointer",
}: {
  initialMethod?: DemoMethod;
}) {
  const { preferences } = useServices();
  const [method, setMethod] = useState(initialMethod);
  const [last, setLast] = useState("None");

  function select(label: string, input: InputMethod) {
    if (label === "Use switch scanning" || label === "Use pointer dwell") {
      const next = label === "Use switch scanning" ? "switch" : "pointer";
      setMethod(next);
      void preferences.update({ inputMethod: next });
    }
    if (label === "Clear") setLast("None");
    else setLast(`${label} (${input})`);
  }

  return (
    <main className={styles.demo}>
      <h1>Selection demo</h1>
      <p>
        {method === "switch"
          ? "Press Space or Enter to choose the highlighted section, then a tile. Choose Back to return to sections."
          : "Rest the pointer on a tile for 1.5 seconds or click it. Select “Use switch scanning” to scan with Space."}
      </p>
      <p role="status">Last selection: {last}</p>
      {sections.map((section) => (
        <DemoSection
          key={section.id}
          section={section}
          method={method}
          select={select}
        />
      ))}
    </main>
  );
}
