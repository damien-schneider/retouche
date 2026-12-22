import { clock, recordedMs } from "../clock";
import { headingOf, locationText } from "../element-markdown";
import {
  elementLabel,
  type VoiceElement,
  type VoiceMoment,
  type VoicePassage,
  type VoiceSession,
  type VoiceStoredShot,
} from "../protocol";
import type { ReviewItem } from "./review-items";
import { passageRuns, type SpokenRun } from "./spoken-timeline";

const SESSION_DATE = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

const OPENING =
  "Feedback the developer spoke while pointing at their running app. Make each change in the code. A quoted heading is the developer's own words; Element and Call site name what they pointed at, and each Screenshot file shows it.";

function itemHeading(item: ReviewItem): string {
  return item.kind === "feedback" ? item.title : `"${item.quote}"`;
}

function elementHeading(element: VoiceElement): string {
  return headingOf({
    component: element.component,
    tag: element.tag,
    text: elementLabel(element),
  });
}

function siteLines(element: VoiceElement | null): string[] {
  const callSite = locationText(element?.callSite ?? null);
  const component = locationText(element?.componentSite ?? null);
  return [
    ...(callSite === null ? [] : [`Call site: ${callSite}`]),
    ...(component === null ? [] : [`Component: ${component}`]),
  ];
}

function factLines(item: ReviewItem): string[] {
  const element = item.moment?.element ?? null;
  const said = `Said at ${clock(item.saidAtMs)}`;
  const isFeedback = item.kind === "feedback";
  const screenshot =
    isFeedback && item.figure !== null ? item.figure : item.screenshot;
  return [
    isFeedback && item.detail !== "" && `Change: ${item.detail}`,
    isFeedback ? `${said}: "${item.quote}"` : said,
    element && `Element: ${elementHeading(element)}`,
    ...siteLines(element),
    item.page !== "" && `Page: ${item.page}`,
    screenshot !== null && `Screenshot: ${screenshot}`,
  ].filter((line): line is string => Boolean(line));
}

function share(part: number, whole: number): string {
  return `${Math.round((part / whole) * 100)}%`;
}

function shotLine({ rect }: VoiceMoment, shot: VoiceStoredShot): string {
  return `Screenshot: ${shot.path}, the element ${share(rect.x, shot.width)} from the left and ${share(rect.y, shot.height)} from the top`;
}

function runLines(run: SpokenRun, session: VoiceSession): string[] {
  const said = `- "${run.text}"`;
  const moment = session.moments.find(({ id }) => id === run.momentId);
  if (moment === undefined) {
    return [said];
  }
  const shot = session.shots.find(({ id }) => id === moment.shotId);
  const facts = [
    ...siteLines(moment.element),
    ...(shot === undefined ? [] : [shotLine(moment, shot)]),
  ];
  return [
    `${said}, pointing at ${elementHeading(moment.element)}`,
    ...facts.map((line) => `  - ${line}`),
  ];
}

/** Splits a passage where the developer pointed elsewhere, so "this" and "that" keep their element. */
export function saidMarkdown(
  session: VoiceSession,
  passage: VoicePassage
): string {
  const page = passage.page === "" ? "" : ` on ${passage.page}`;
  return [
    `### Said at ${clock(passage.startMs)}${page}`,
    ...passageRuns(passage, session.moments).flatMap((run) =>
      runLines(run, session)
    ),
  ].join("\n");
}

export function itemMarkdown(item: ReviewItem, number: number): string {
  const marker = `${number}. `;
  const indent = " ".repeat(marker.length);
  const bullets = factLines(item).map((line) => `${indent}- ${line}`);
  return [`${marker}${itemHeading(item)}`, ...bullets].join("\n");
}

export function cardMarkdown(item: ReviewItem): string {
  const bullets = factLines(item).map((line) => `- ${line}`);
  return [`### ${itemHeading(item)}`, ...bullets].join("\n");
}

function sessionHeading(session: VoiceSession): string {
  const pages = new Set([
    ...session.passages.map(({ page }) => page),
    ...session.moments.map(({ page }) => page),
  ]);
  return [
    `# Voice session, ${SESSION_DATE.format(session.startedAt)}`,
    clock(recordedMs(session)),
    [...pages].filter(Boolean).join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function sessionMarkdown(
  session: VoiceSession,
  items: ReviewItem[]
): string {
  return [
    sessionHeading(session),
    OPENING,
    ...items.map((item, index) => itemMarkdown(item, index + 1)),
  ].join("\n\n");
}
