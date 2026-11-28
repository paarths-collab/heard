import { useState } from "react";
import { SelectableTile } from "../../accessibility/components";
import styles from "../layout/communication.module.css";

/** Bound text by Unicode characters, retaining spaces and every character. */
export function textPages(text: string, size = 100): string[] {
  const chars = Array.from(text);
  const limit = Number.isFinite(size) ? Math.max(1, Math.floor(size)) : 100;
  const pages: string[] = [];
  for (let start = 0; start < chars.length;) {
    let end = Math.min(start + limit, chars.length);
    if (end < chars.length) {
      const space = chars.slice(start, end).lastIndexOf(" ");
      if (space > limit / 2) end = start + space + 1;
    }
    pages.push(chars.slice(start, end).join(""));
    start = end;
  }
  return pages.length ? pages : [""];
}

export function PagedText({
  text,
  sectionId,
  onClose,
  action,
}: {
  text: string;
  sectionId: string;
  onClose(): void;
  action?: { label: string; run(): void };
}) {
  const pages = textPages(text);
  const [requested, setPage] = useState(0);
  const page = Math.min(requested, pages.length - 1);
  return (
    <>
      <p className={styles.reading} role="status">
        {pages[page]}
      </p>
      <p>
        Part {page + 1} of {pages.length}
      </p>
      <div className={styles.quadrants}>
        <SelectableTile
          id={sectionId + "/read-previous"}
          sectionId={sectionId}
          label="Previous text"
          disabled={page === 0}
          onActivate={() => setPage(page - 1)}
        />
        <SelectableTile
          id={sectionId + "/read-next"}
          sectionId={sectionId}
          label="Next text"
          disabled={page + 1 === pages.length}
          onActivate={() => setPage(page + 1)}
        />
        {action && (
          <SelectableTile
            id={sectionId + "/read-action"}
            sectionId={sectionId}
            label={action.label}
            onActivate={action.run}
          />
        )}
        <SelectableTile
          id={sectionId + "/read-back"}
          sectionId={sectionId}
          label="Back"
          onActivate={onClose}
        />
      </div>
    </>
  );
}
