import { z } from "zod";

import {
  LIVE_FILE_EXTENSION,
  type LiveFile,
  liveSessionSchema,
} from "../../../live/live-protocol";
import type { VoiceSession } from "../../../protocol";
import { blobDataUrl } from "../../voice/record/screens/blob-data-url";
import type { RecordingSource } from "../send/live-sender";

// Some browsers read the address only after the click returns, and none says when it is done.
const REVOKE_AFTER_MS = 40_000;

const FORMAT: Pick<LiveFile, "format" | "version"> = {
  format: "retouche-live",
  version: 1,
};

function twoDigits(value: number): string {
  return String(value).padStart(2, "0");
}

export function liveFileName(startedAt: number): string {
  const date = new Date(startedAt);
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()];
  const time = [date.getHours(), date.getMinutes()];
  return `retouche-${day.map(twoDigits).join("-")}-${time.map(twoDigits).join("")}${LIVE_FILE_EXTENSION}`;
}

/** The recording as one `LiveFile`. Each picture is handed to the browser once written, so memory holds one at a time. */
export async function liveFile(
  session: VoiceSession,
  source: Pick<RecordingSource, "readShot">
): Promise<Blob> {
  const recorded = liveSessionSchema.parse(session);
  const head = JSON.stringify({ ...FORMAT, session: recorded });
  const parts: BlobPart[] = [`${head.slice(0, -1)},"shots":{`];
  for (const [index, { id }] of recorded.shots.entries()) {
    const image = await source.readShot({ session: session.id, shot: id });
    const url = z.string().parse(await blobDataUrl(image));
    const comma = index === 0 ? "" : ",";
    parts.push(
      new Blob([`${comma}${JSON.stringify(id)}:${JSON.stringify(url)}`])
    );
  }
  return new Blob([...parts, "}}"], { type: "application/json" });
}

/** Saves the file. The link is never in the page, whose click listeners would take it for the person's. */
export function saveFile(file: Blob, name: string): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.download = name;
  link.href = url;
  link.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, REVOKE_AFTER_MS);
}
