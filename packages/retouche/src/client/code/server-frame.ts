import { isFiber } from "bippy";
import { z } from "zod";

import { SERVER_FRAME_ORIGIN } from "../../protocol";
import {
  fiberOfNode,
  findDescendant,
  type ReactOwner,
  writtenFiber,
} from "../fiber/react-fiber";

const DEFAULT_ENVIRONMENT = "Server";
const WINDOWS_PATH = /^[a-z]:[\\/]/i;
// Chrome writes `Page (about://…:1:2)`, Firefox `Page@about://…:1:2`.
const PRINTED_FRAME = new RegExp(
  String.raw`(?<=[(@\s])(${SERVER_FRAME_ORIGIN}\S+?):(\d+):(\d+)(?=\)?\s*$)`,
  "m"
);

const sentFramesSchema = z.array(
  z.tuple([z.string(), z.string(), z.number(), z.number()]).rest(z.unknown())
);

interface ServerFrame {
  columnNumber: number;
  fileName: string;
  lineNumber: number;
}

export function debugStackOf(creation: ReactOwner): Error | null | undefined {
  return isFiber(creation)
    ? writtenFiber(creation)._debugStack
    : creation.debugStack;
}

function fileUrl(path: string): string {
  const rooted = WINDOWS_PATH.test(path)
    ? `/${path.replaceAll("\\", "/")}`
    : path;
  return rooted.startsWith("/")
    ? `file://${encodeURI(rooted).replaceAll("#", "%23").replaceAll("?", "%3F")}`
    : path;
}

function sentFrame(creation: ReactOwner): ServerFrame | null {
  if (isFiber(creation)) {
    return null;
  }
  const sent = sentFramesSchema.safeParse(creation.stack);
  const [, path = "", lineNumber = 0, columnNumber = 0] =
    (sent.success ? sent.data[0] : null) ?? [];
  if (path === "") {
    return null;
  }
  const environment = encodeURIComponent(creation.env ?? DEFAULT_ENVIRONMENT);
  return {
    columnNumber,
    fileName: `about://React/${environment}/${fileUrl(path)}`,
    lineNumber,
  };
}

function printedFrame(creation: ReactOwner): ServerFrame | null {
  const [, fileName, line, column] =
    PRINTED_FRAME.exec(debugStackOf(creation)?.stack ?? "") ?? [];
  return fileName === undefined
    ? null
    : { columnNumber: Number(column), fileName, lineNumber: Number(line) };
}

// Safari prints no address for the frames React replays from the server, so the ones the server sent are read first.
export function serverFrameOf(creation: ReactOwner): ServerFrame | null {
  return sentFrame(creation) ?? printedFrame(creation);
}

export function elementWrittenBy(
  component: ReactOwner,
  node: Element
): ReactOwner | null {
  const host = fiberOfNode(node);
  if (!host || isFiber(component)) {
    return null;
  }
  const isWritten = ({ owner }: { owner?: ReactOwner | null }) =>
    owner === component;
  const written = findDescendant(
    host,
    (fiber) => fiber._debugInfo?.some(isWritten) === true
  );
  return written?._debugInfo?.find(isWritten) ?? null;
}
