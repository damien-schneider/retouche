import { stripVTControlCharacters } from "node:util";

// A sentence can hide in these: an agent reads it, a person sees nothing. The two that hold an
// emoji together stay where they do.
const INVISIBLE =
  /(?!(?<=\p{Emoji})\uFE0F|(?<=[\p{Emoji}\uFE0F])\u200D\p{Extended_Pictographic})\p{Default_Ignorable_Code_Point}/gu;

const UNPRINTABLE = /(?:(?!\u200D)[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s])+/gu;

/** Words from a page or a person, safe to print: one line, no escape sequence, nothing invisible. */
export function terminalLine(text: string): string {
  return stripVTControlCharacters(text)
    .replaceAll(INVISIBLE, "")
    .replaceAll(UNPRINTABLE, " ")
    .trim();
}
