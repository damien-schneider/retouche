import { appendFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { z } from "zod";

import type { recordingEventSchema } from "../recording/recording-events";

type Line = z.input<typeof recordingEventSchema>;
type PointedLine = Extract<Line, { type: "pointed" }>;

export const STARTED_AT = Date.parse("2026-12-27T14:00:00.000Z");

export function started({
  continues,
  pid = process.pid,
}: { continues?: string; pid?: number } = {}): Line {
  return {
    at: new Date(STARTED_AT).toISOString(),
    continues,
    language: "en-US",
    pid,
    type: "started",
    version: 1,
  };
}

export const ended: Line = { atMs: 60_000, type: "ended" };

export function said(text: string, startMs: number): Line {
  const words = text
    .split(" ")
    .map((word, index) => ({ atMs: startMs + index * 200, text: word }));
  const endMs = startMs + words.length * 200;
  return { endMs, startMs, type: "said", words };
}

export function pointed(
  id: string,
  atMs: number,
  {
    label = `Button ${id}`,
    page,
  }: { label?: string } & Pick<PointedLine, "page"> = {}
): Line {
  return {
    app: { name: "Dia", path: "/Applications/Dia.app" },
    atMs,
    element: {
      classes: [],
      frame: { height: 10, width: 10, x: 0, y: 0 },
      label,
      role: "button",
    },
    id,
    inside: [],
    page,
    pointer: { x: 5, y: 5 },
    type: "pointed",
  };
}

export function selected(id: string, atMs: number, text: string): Line {
  return { app: { name: "Terminal" }, atMs, id, text, type: "selected" };
}

export function focused(page?: PointedLine["page"]): Line {
  return {
    app: { name: "Dia" },
    atMs: 0,
    page,
    type: "focused",
  };
}

/** The recordings of one developer, on a disk of their own. */
export class Recordings {
  static readonly live = "20261227-140000000";
  static readonly between = "20261227-143000000";
  static readonly later = "20261227-150000000";

  readonly folder = mkdtempSync(join(tmpdir(), "retouche-look-"));

  write(lines: Line[], id = Recordings.live): void {
    this.writeText(
      lines.map((line) => `${JSON.stringify(line)}\n`).join(""),
      id
    );
  }

  writeText(text: string, id = Recordings.live): void {
    mkdirSync(join(this.folder, id), { recursive: true });
    appendFileSync(join(this.folder, id, "events.jsonl"), text);
  }
}
