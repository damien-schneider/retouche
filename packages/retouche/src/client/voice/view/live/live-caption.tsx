import { useState } from "react";

import { elementTag } from "../../../panel/element-names";
import { useComponentName } from "../../../picker/notes/element-context";
import { useHeldSpace } from "../../page/use-held-space";
import type { VoiceFeed } from "../../voice";
import { captionPresence } from "../run/card-landing";
import { useLive } from "./live-values";

const BAR_TAIL = 90;
const WORD_GAPS = /\s+/;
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
  if (tail !== "") {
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

interface ShownWord {
  delay: number;
  key: string;
  text: string;
}

// A streamed word arrives in pieces and punctuation lands after it: a word that only grew or shrank stays the same word.
function isSameWord(word: string, before: string): boolean {
  return word.startsWith(before) || before.startsWith(word);
}

// Only a word new to the caption blurs in; one already shown keeps its key and delay, so its animation never restarts.
function shownWords(words: string[], before: ShownWord[]): ShownWord[] {
  const kept = words.map((word, index) => {
    const old = before[index];
    return old && isSameWord(word, old.text) ? { ...old, text: word } : null;
  });
  const fresh = kept.filter((word) => word === null).length;
  const stagger = Math.min(STAGGER.most, STAGGER.span / Math.max(1, fresh));
  let rank = 0;
  return words.map(
    (word, index) =>
      kept[index] ?? {
        delay: stagger * rank++,
        key: `${index}:${word}`,
        text: word,
      }
  );
}

export function LiveCaption({ feed }: { feed: VoiceFeed }) {
  const interim = useLive(feed, heardWords);
  const isInstalling = useLive(feed, (live) => live.isInstalling);
  const quiet = isInstalling ? INSTALLING : "Listening…";
  const [reveal, setReveal] = useState<{ text: string; words: ShownWord[] }>({
    text: "",
    words: [],
  });
  if (interim !== reveal.text) {
    const words = interim.split(WORD_GAPS).filter(Boolean);
    setReveal({ text: interim, words: shownWords(words, reveal.words) });
  }
  const isQuiet = interim === "";
  return (
    <p className="dt-voice-caption">
      {!isQuiet && (
        <span className="dt-voice-said" ref={captionPresence}>
          {reveal.words.map(({ delay, key, text }) => (
            <span
              className="dt-voice-word"
              key={key}
              style={{ animationDelay: `${delay}ms` }}
            >
              {text}{" "}
            </span>
          ))}
        </span>
      )}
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
  const tag = elementTag(component, pointed.localName);
  return (
    <span className="dt-voice-pointing">
      Pointing at <code key={tag}>{tag}</code>
    </span>
  );
}
