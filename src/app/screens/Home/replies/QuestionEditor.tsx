import { useState } from "react";
import {
  SelectableTile,
  useSelectable,
} from "../../../../accessibility/components";
import { useServices } from "../../../services/ServicesProvider";
import styles from "../../../layout/communication.module.css";
import editorStyles from "./QuestionEditor.module.css";

export function QuestionEditor({
  initial,
  compact,
  onClose,
}: {
  initial: string;
  compact: boolean;
  onClose(): void;
}) {
  const { conversation } = useServices();
  const [draft, setDraft] = useState(initial);
  const { ref } = useSelectable<HTMLTextAreaElement>({
    id: "replies/question-field",
    sectionId: "replies",
    label: "Question from family",
    onActivate: () => ref.current?.focus(),
  });
  return (
    <div className={editorStyles.editor} data-unsaved={draft !== initial}>
      <p>
        A helper can type or correct what was said. The patient chooses their
        own reply.
      </p>
      <label>
        Question from family
        <textarea
          ref={ref}
          value={draft}
          maxLength={1200}
          onChange={(event) => setDraft(event.target.value)}
        />
      </label>
      <div className={compact ? styles.quadrants : styles.grid}>
        <SelectableTile
          id="replies/use-question"
          sectionId="replies"
          label="Get replies"
          disabled={!draft.trim()}
          onActivate={() => {
            conversation.addUtterance(draft.trim(), true);
            onClose();
          }}
        />
        <SelectableTile
          id="replies/cancel-question"
          sectionId="replies"
          label="Cancel"
          onActivate={onClose}
        />
      </div>
    </div>
  );
}
