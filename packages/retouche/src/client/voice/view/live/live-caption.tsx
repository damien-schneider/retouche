import { useState } from "react";

import { elementTag } from "../../../panel/element-names";
import { useComponentName } from "../../../picker/notes/element-context";
import { useHeldSpace } from "../../page/use-held-space";
import type { VoiceFeed } from "../../voice";
import { useLive } from "./live-values";

const BAR_TAIL = 90;
const POINTED_TEXT = 80;
const WORD_GAPS = /\s+/;
const WHITESPACE = /\s+/g;
const STAGGER = { most: 35, span: 900 } as const;
const INSTALLING = "Downloading the language…";
const WORD_CHARACTER = /[\p{L}\p{N}]/u;

function heardWords({ interim }: { interim: string }): string {
  return WORD_CHARACTER.test(interim) ? interim : "";
}

export function SpaceHint({ isHeld }: { isHeld: boolean }) {
  if (isHeld) {
    return <>Outline hidden</>;
  }
  return (
    <>
      Hold <kbd>Space</kbd> to hide outline
    </>
  );
}

export function BarCaption({ feed }: { feed: VoiceFeed }) {
  const tail = useLive(feed, (live) => heardWords(live).slice(-BAR_TAIL));
  const isInstalling = useLive(feed, (live) => live.isInstalling);
  const isHeld = useHeldSpace(true);
  if (tail) {
    return (
      <span aria-hidden="true" className="dt-voice-ticker">
        <span>{tail}</span>
      </span>
    );
  }
  return (
    <span aria-hidden="true" className="dt-voice-ticker" data-idle="true">
      <span>{isInstalling ? INSTALLING : <SpaceHint isHeld={isHeld} />}</span>
    </span>
  );
}

function sharedStart(words: string[], before: string[]): number {
  let shared = 0;
  while (shared < words.length && words[shared] === before[shared]) {
    shared += 1;
  }
  return shared;
}

export function LiveCaption({ feed }: { feed: VoiceFeed }) {
  const interim = useLive(feed, heardWords);
  const isInstalling = useLive(feed, (live) => live.isInstalling);
  const quiet = isInstalling ? INSTALLING : "Listening…";
  const words = interim.split(WORD_GAPS).filter(Boolean);
  const [reveal, setReveal] = useState({ from: 0, text: "", words });
  if (interim !== reveal.text) {
    setReveal({ from: sharedStart(words, reveal.words), text: interim, words });
  }
  const stagger = Math.min(
    STAGGER.most,
    STAGGER.span / Math.max(1, words.length - reveal.from)
  );
  const isQuiet = words.length === 0;
  return (
    <p className="dt-voice-caption">
      {words.map((word, index) => (
        <span
          className="dt-voice-word"
          key={`${index}:${word}`}
          style={{
            animationDelay: `${Math.max(0, index - reveal.from) * stagger}ms`,
          }}
        >
          {word}{" "}
        </span>
      ))}
      <span aria-hidden="true" className="dt-voice-caret" />
      {isQuiet && (
        <span className="dt-voice-shimmer dt-voice-quiet">{quiet}</span>
      )}
    </p>
  );
}

export function PointedChip({ feed }: { feed: VoiceFeed }) {
  const pointed = useLive(feed, (live) => live.pointed);
  const component = useComponentName(pointed);
  if (!pointed) {
    return (
      <span className="dt-voice-pointing" data-idle="true">
        Point at what you mean
      </span>
    );
  }
  const text = pointed.textContent
    .slice(0, POINTED_TEXT * 2)
    .replaceAll(WHITESPACE, " ")
    .trim()
    .slice(0, POINTED_TEXT);
  return (
    <span className="dt-voice-pointing">
      Pointing at <code>{elementTag(component, pointed.localName)}</code>
      {text && <q>{text}</q>}
    </span>
  );
}
