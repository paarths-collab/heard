import type { InputMethod } from "../../../../contracts";
import { TileSection, type Choice } from "../../../components/TileSection";
import { StatePanel } from "../../../components/StatePanel";

export function RepliesSlot({
  method,
  back,
}: {
  method: InputMethod | null;
  back?: Choice;
}) {
  return (
    <TileSection
      id="replies"
      label="Replies"
      choices={[]}
      method={method}
      back={back}
    >
      <StatePanel state="ready" message="No question yet" />
    </TileSection>
  );
}
