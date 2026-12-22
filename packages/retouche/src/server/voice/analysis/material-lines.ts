import { clock } from "../../../clock";
import {
  elementLabel,
  type VoiceElement,
  type VoiceFeedback,
  type VoiceMoment,
  type VoicePassage,
  type VoiceShot,
  type VoiceSite,
} from "../../../protocol";
import { passageRuns } from "../../../voice/spoken-timeline";
import { inertUntrustedTags } from "../untrusted-text";

export interface Labels {
  feedback: ReadonlyMap<string, string>;
  moments: ReadonlyMap<string, string>;
  passages: ReadonlyMap<string, string>;
}

export interface AttachedShot {
  image: number;
  shot: VoiceShot;
}

const WHITESPACE = /\s+/g;
// The page's DOM sets tag and role: plain only while too short to carry a sentence.
const PAGE_NAME = /^[a-z][a-z0-9-]{0,23}$/i;

function plain(text: string): string {
  return inertUntrustedTags(text.replaceAll(WHITESPACE, " ").trim());
}

export function untrusted(text: string): string {
  return `<untrusted>${plain(text)}</untrusted>`;
}

function pageName(text: string): string {
  return PAGE_NAME.test(text) ? text : untrusted(text);
}

function percent(part: number, whole: number): string {
  return `${Math.round((part / whole) * 100)}%`;
}

function aliasList(
  ids: readonly string[],
  labels: ReadonlyMap<string, string>
): string {
  return ids.flatMap((id) => labels.get(id) ?? []).join(", ");
}

function siteFacts(label: string, site: VoiceSite | null): string[] {
  if (site === null) {
    return [];
  }
  const line = site.line === null ? "" : `:${site.line}`;
  return [`${label} ${plain(`${site.path}${line}`)}`];
}

function elementName(element: VoiceElement): string {
  return `<${element.component === null ? pageName(element.tag) : plain(element.component)}>`;
}

function elementText(element: VoiceElement): string {
  const facts = [
    ...(element.component === null ? [] : [`tag ${pageName(element.tag)}`]),
    ...(element.role === null ? [] : [`role ${pageName(element.role)}`]),
  ];
  const details = facts.length > 0 ? ` (${facts.join(", ")})` : "";
  const text = plain(elementLabel(element));
  const shown = text === "" ? "" : ` ${untrusted(`"${text}"`)}`;
  return `${elementName(element)}${details}${shown}`;
}

function placement(moment: VoiceMoment, { image, shot }: AttachedShot): string {
  const { rect } = moment;
  const at = `${percent(rect.x, shot.width)} ${percent(rect.y, shot.height)}`;
  const size = `${percent(rect.width, shot.width)}×${percent(rect.height, shot.height)}`;
  return `at ${at} of image ${image}, ${size}`;
}

export function momentLine(
  moment: VoiceMoment,
  attached: ReadonlyMap<string, AttachedShot>,
  labels: Labels
): string {
  const action =
    moment.kind === "click"
      ? "clicked"
      : `pointed ${(moment.durationMs / 1000).toFixed(1)} s at`;
  const shot = attached.get(moment.shotId ?? "");
  return [
    `${labels.moments.get(moment.id) ?? ""} ${clock(moment.atMs)} ${action} ${elementText(moment.element)}`,
    ...siteFacts("call site", moment.element.callSite),
    ...siteFacts("component", moment.element.componentSite),
    ...(shot === undefined ? [] : [placement(moment, shot)]),
  ].join(" · ");
}

function spokenText(
  passage: VoicePassage,
  labels: Labels,
  moments: readonly VoiceMoment[]
): string {
  const byId = new Map(moments.map((moment) => [moment.id, moment]));
  const runs = passageRuns(passage, moments);
  if (runs.length === 0) {
    return plain(passage.text);
  }
  return runs
    .map(({ momentId, text }, index) => {
      const moment = byId.get(momentId ?? "");
      if (moment === undefined) {
        return index === 0 ? plain(text) : `⟨nothing⟩ ${plain(text)}`;
      }
      return `⟨${labels.moments.get(moment.id) ?? ""} ${elementName(moment.element)}⟩ ${plain(text)}`;
    })
    .join(" ");
}

export function passageLines(
  passage: VoicePassage,
  labels: Labels,
  moments: readonly VoiceMoment[]
): string[] {
  const head = `${labels.passages.get(passage.id) ?? ""} [${clock(passage.startMs)}–${clock(passage.endMs)}] page ${untrusted(passage.page)}: ${spokenText(passage, labels, moments)}`;
  const candidates = aliasList(passage.momentIds, labels.moments);
  return candidates === "" ? [head] : [head, `  candidates: ${candidates}`];
}

export function feedbackLine(item: VoiceFeedback, labels: Labels): string {
  const moment = labels.moments.get(item.momentId ?? "");
  const at = moment === undefined ? "" : ` moment ${moment}`;
  const written = `title: ${item.title} · detail: ${item.detail} · quote: ${item.quote}`;
  return `${labels.feedback.get(item.id) ?? ""} (${aliasList(item.passageIds, labels.passages)})${at} ${untrusted(written)}`;
}

export function section(title: string, lines: readonly string[]): string {
  return [`${title}:`, ...(lines.length > 0 ? lines : ["(none)"])].join("\n");
}
