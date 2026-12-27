import type { EditorId } from "../../../../protocol";
import type { PassageItem } from "../../../../voice/review-items";
import { landFromCaption } from "../../view/run/card-landing";
import { CardFoot } from "../card-foot";
import type { Copier } from "../copy/use-copier";
import type { ShotSource } from "../figure/use-shot";
import { PointedAttachments } from "./pointed-attachments";

/** What was said, under what it pointed at. */
export function PassageCard({
  copier,
  editor,
  isUnderstanding,
  item,
  number,
  shots,
  showsPage,
}: {
  copier: Copier;
  editor: EditorId | null;
  isUnderstanding: boolean;
  item: PassageItem;
  number: number;
  shots: ShotSource;
  showsPage: boolean;
}) {
  return (
    <article
      className="dt-voice-card"
      data-kind="passage"
      data-understanding={isUnderstanding}
    >
      <PointedAttachments
        editor={editor}
        moments={item.pointed}
        shots={shots}
      />
      <div className="dt-voice-bubble">
        <h3 className="dt-card-title" ref={landFromCaption}>
          <q className={isUnderstanding ? "dt-voice-shimmer" : undefined}>
            {item.quote}
          </q>
        </h3>
      </div>
      <CardFoot
        copier={copier}
        item={item}
        number={number}
        showsPage={showsPage}
        tool={null}
      />
    </article>
  );
}
