import type { SyntheticEvent } from "react";

import type { Viewed } from "../pictures/viewer";
import type { TimedRun, TimedWord } from "../reading/spoken-words";
import type { PassageRow } from "../reading/timeline";
import { ElementCard } from "./element-card";
import type { Aim } from "./track/tape";

interface PassageProps {
  aim: Aim | null;
  onAim: (aim: Aim) => void;
  onView: (viewed: Viewed) => void;
  passage: PassageRow;
  recording: string;
}

/** What was said, over what it points at. */
export function Passage(props: PassageProps) {
  const { aim, onAim, onView, passage, recording } = props;
  const { pointed, runs } = passage;
  return (
    <div className="flex flex-col items-start gap-2">
      {runs.length > 0 && <Words aim={aim} onAim={onAim} runs={runs} />}
      {pointed.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" onPointerOver={keepAim}>
          {pointed.map((moment) => (
            <li className="min-w-0" key={moment.pointed.id}>
              <ElementCard
                isLit={moment.pointed.id === aim?.momentId}
                moment={moment}
                onAim={onAim}
                onView={onView}
                recording={recording}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Between two words or two cards, the last one stays lit: the timeline lets go of it anywhere else. */
function keepAim(event: SyntheticEvent): void {
  event.stopPropagation();
}

interface WordsProps {
  aim: Aim | null;
  onAim: (aim: Aim) => void;
  runs: TimedRun[];
}

function Words({ aim, onAim, runs }: WordsProps) {
  // Pointing at one thing all along, the card below already says which.
  const tellsWhich = runs.length > 1;
  return (
    <p
      className="text-[0.9375rem]/5.5 text-pretty select-text"
      onPointerOver={keepAim}
    >
      {runs.map(({ momentId, words }, index) => (
        <span key={`${index}-${momentId}`}>
          {index > 0 && <Divider />}
          <mark
            className="data-lit:bg-fill-strong -mx-0.5 rounded-sm bg-transparent box-decoration-clone px-0.5 py-0.5 text-inherit transition-colors"
            data-lit={
              (tellsWhich && momentId !== null && momentId === aim?.momentId) ||
              undefined
            }
          >
            {words.map((word, place) => (
              <span
                className="data-lit:text-pointed-text transition-colors"
                data-lit={isSaidDuring(word, aim) || undefined}
                key={`${place}-${word.text}`}
                onPointerOver={() => {
                  onAim({ fromMs: word.fromMs, momentId, toMs: word.toMs });
                }}
              >
                {place > 0 && " "}
                {word.text}
              </span>
            ))}
          </mark>
        </span>
      ))}
    </p>
  );
}

/** Lit from its element, a whole run is lit rather than each of its words. */
function isSaidDuring({ fromMs, toMs }: TimedWord, aim: Aim | null): boolean {
  return aim?.fromMs === fromMs && aim.toMs === toMs;
}

/** What follows is about something else. Its space is also the one between the words, once copied. */
function Divider() {
  return (
    <>
      <span
        aria-hidden
        className="bg-pointed mr-1 ml-2 inline-block h-3.5 w-0.5 rounded-full align-[-0.125rem]"
      />{" "}
    </>
  );
}
