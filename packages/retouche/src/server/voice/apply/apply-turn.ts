import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";

import type { ActiveSession, ContentBlock } from "@agentclientprotocol/sdk";

import type { VoiceSession } from "../../../protocol";
import { REPORT_TOOL } from "../../../voice/follow-prompt";
import { promptTurn, type PromptedTurn } from "../agents/acp/acp-turn";
import type { FollowEvent } from "../follow/follow-feed";
import { readFollow } from "../follow/follow-files";
import { recordReport } from "../follow/follow-next";
import { eventText } from "../follow/follow-text";
import type { ApplyLog } from "./apply-files";

type TurnEvent = Exclude<FollowEvent, { kind: "ended" }>;

export const UNREPORTED = "ended without a report";

const INTRO = `You are editing this repository while the developer reviews their running app by voice. Retouche sends you one request per turn: make the change it asks for in the code, nothing beyond it, then report the card with the \`${REPORT_TOOL}\` tool as the request says, and end your turn.`;

const MEDIA_TYPES = new Map(
  Object.entries({
    ".jpeg": "image/jpeg",
    ".jpg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
  } satisfies Record<string, string>)
);

export interface EditTurn {
  folder: string;
  imagesInline: boolean;
  isFirst: boolean;
  log: ApplyLog;
  now: () => number;
  session: ActiveSession;
  workspace: string;
}

export function cardOf(event: TurnEvent): string | null {
  if (event.kind === "said") {
    return null;
  }
  return event.kind === "new" || event.kind === "revised"
    ? event.card.id
    : event.id;
}

function imagePaths(session: VoiceSession, text: string): string[] {
  const figures = session.feedback.flatMap(({ figure }) =>
    figure === null ? [] : [figure]
  );
  const paths = [...session.shots.map(({ path }) => path), ...figures];
  return [...new Set(paths)].filter((path) => text.includes(path));
}

async function imageBlock(
  path: string,
  workspace: string
): Promise<ContentBlock[]> {
  const mimeType = MEDIA_TYPES.get(extname(path).toLowerCase());
  const bytes = await readFile(resolve(workspace, path)).catch(() => null);
  return mimeType === undefined || bytes === null
    ? []
    : [{ data: bytes.toString("base64"), mimeType, type: "image" }];
}

/** The event as the agent reads it, with the screenshots it names attached when the agent takes images. */
export async function editBlocks(
  turn: Pick<EditTurn, "imagesInline" | "isFirst" | "workspace">,
  handed: { event: TurnEvent; session: VoiceSession }
): Promise<ContentBlock[]> {
  const told = eventText(handed.event, handed.session, { kind: "apply" });
  const text = turn.isFirst ? `${INTRO}\n\n${told}` : told;
  const images = turn.imagesInline
    ? await Promise.all(
        imagePaths(handed.session, text).map(
          async (path) => await imageBlock(path, turn.workspace)
        )
      )
    : [];
  return [{ text, type: "text" }, ...images.flat()];
}

/**
 * Records `card` as skipped when the turn left it at "working": the card
 * never reads as applied unless the agent said so.
 */
export async function closeCard(
  turn: Pick<EditTurn, "folder" | "now">,
  handed: { card: string; session: VoiceSession }
): Promise<boolean> {
  const follow = await readFollow(handed.session.folder);
  if (follow?.cards[handed.card]?.state !== "working") {
    return true;
  }
  await recordReport(
    turn.folder,
    { id: handed.card, note: UNREPORTED, outcome: "skipped" },
    turn.now()
  );
  return false;
}

export async function takeEditTurn(
  turn: EditTurn,
  handed: { event: TurnEvent; session: VoiceSession }
): Promise<PromptedTurn> {
  const card = cardOf(handed.event);
  turn.log.write({ card, event: handed.event.kind, kind: "turn" });
  const blocks = await editBlocks(turn, handed);
  const prompted = await promptTurn(turn.session, blocks, (step) => {
    turn.log.write({ kind: "step", step });
  });
  const isReported =
    card === null || (await closeCard(turn, { card, session: handed.session }));
  turn.log.write({
    card,
    isReported,
    kind: "turn-end",
    stopReason: prompted.stopReason,
  });
  return prompted;
}
