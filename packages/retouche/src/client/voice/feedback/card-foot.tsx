import type { ReactNode } from "react";

import { clock } from "../../../clock";
import type { ReviewItem } from "../../../voice/review-items";
import { itemMarkdown } from "../../../voice/voice-markdown";
import { COPY_NAME, CopyButton } from "./copy/copy-button";
import type { Copier } from "./copy/use-copier";

/** When and where it was said, with its tools. */
export function CardFoot({
  copier,
  item,
  number,
  showsPage,
  tool,
}: {
  copier: Copier;
  item: ReviewItem;
  number: number;
  showsPage: boolean;
  tool: ReactNode;
}) {
  return (
    <footer>
      <p className="dt-voice-meta">
        <time>{clock(item.saidAtMs)}</time>
        {showsPage && <span>{item.page}</span>}
      </p>
      <div className="dt-voice-card-tools">
        <CopyButton
          copier={copier}
          label={COPY_NAME}
          request={{
            format: ([copied]) => (copied ? itemMarkdown(copied, number) : ""),
            items: [item],
            key: item.id,
          }}
          variant="icon"
        />
        {tool}
      </div>
    </footer>
  );
}
