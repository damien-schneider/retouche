import { clock } from "../../../clock";
import { headingOf, locationText } from "../../../element-markdown";
import {
  elementLabel,
  elementSite,
  type VoiceElement,
  type VoiceMoment,
  type VoicePassage,
} from "../../../protocol";
import { terminalLine } from "./terminal-text";

export const SHORT_REQUEST_CHARS = 160;

function shortened(text: string, maxChars: number): string {
  const left = text.length - maxChars;
  return left > 0
    ? `${text.slice(0, maxChars).trimEnd()}… (${left} more characters)`
    : text;
}

// What a library drew has no line of its own: the nearest code around it is where to look.
function placeOf(element: VoiceElement): string {
  const own = locationText(elementSite(element));
  const around = locationText(element.around?.[0] ?? null);
  return own ?? (around === null ? "not found in the code" : `in ${around}`);
}

function pointedElement({ element }: VoiceMoment): string {
  const { component, tag } = element;
  const heading = headingOf({ component, tag, text: elementLabel(element) });
  return `${heading} ${placeOf(element)}`;
}

function pagesOf(passage: VoicePassage, moments: VoiceMoment[]): string {
  const pages = new Set([passage.page, ...moments.map(({ page }) => page)]);
  const named = [...pages].map(terminalLine).filter((page) => page !== "");
  return named.length === 0 ? "" : ` on ${named.join(", ")}`;
}

/**
 * One request on one line: when, on which page, the words, and each element pointed at with its
 * file and line. Whole unless `maxChars` is given: what is approved must have been on screen.
 */
export function requestLine(
  passage: VoicePassage,
  moments: readonly VoiceMoment[],
  maxChars = Number.POSITIVE_INFINITY
): string {
  const { momentIds, startMs, text } = passage;
  const shown = moments.filter(({ id }) => momentIds.includes(id));
  const pointed = shown.map(pointedElement);
  const words = shortened(terminalLine(text), maxChars);
  const said = `${clock(startMs)}${pagesOf(passage, shown)} "${words}"`;
  return pointed.length === 0
    ? said
    : `${said} → ${terminalLine(pointed.join(", "))}`;
}
