import type { CSSProperties } from "react";

import type { CaptionLine } from "../app/contract.gen";
import { type Store, useStore } from "../app/store";
import { lineKey, type ShownCaptions } from "./shown-captions";

/** The person hears themselves: read aloud, it would talk over them. */
export function Captions({ shown }: { shown: Store<ShownCaptions> }) {
  const { isLeaving, lines } = useStore(shown);
  return (
    <div aria-hidden className="captions" data-leaving={isLeaving || undefined}>
      {lines.map((line, index) => (
        <Line
          key={lineKey(line)}
          line={line}
          linesAfter={lines.length - 1 - index}
        />
      ))}
    </div>
  );
}

interface LineProps {
  line: CaptionLine;
  linesAfter: number;
}

function Line({ line, linesAfter }: LineProps) {
  const row: CSSProperties = { "--lines-after": linesAfter };
  return (
    <p className="caption-line" data-after={linesAfter} style={row}>
      {line.words.map(({ arrival, id, text }) => (
        <span
          className="caption-word"
          key={id}
          style={{ "--arrival": arrival }}
        >
          {text}{" "}
        </span>
      ))}
    </p>
  );
}
