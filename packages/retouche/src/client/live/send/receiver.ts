import type { z } from "zod";

import {
  LISTEN_ORIGIN,
  LIVE_HEADER,
  LIVE_SHOT_TYPE,
  type LiveCode,
  liveCodeSchema,
  livePairAnswerSchema,
  type LiveReceipt,
  liveReceiptSchema,
  type LiveSession,
  liveSessionPath,
  liveShotPath,
} from "../../../live/live-protocol";
import type { ListedTranscriber } from "../../../protocol";
import {
  type VoiceTranscript,
  voiceTranscribersSchema,
  voiceTranscriptSchema,
} from "../../../voice/transcription-wire";

/** Whoever takes the recordings: the app's own route, or `retouche listen` on this computer. */
export interface Receiver {
  base: string;
  headers: Record<string, string>;
  init: RequestInit;
}

interface Delivery {
  body: BodyInit;
  path: string;
  signal: AbortSignal;
  type: string;
}

const ANSWER_WITHIN_MS = 60_000;

/** `status` is null when no answer came back. */
export class ReceiverError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null, cause?: unknown) {
    super(message, { cause });
    this.name = "ReceiverError";
    this.status = status;
  }
}

/** The app's route at `sendTo`, which gets the cookies that say who is recording. */
export function routeReceiver(sendTo: string): Receiver {
  const { origin, pathname } = new URL(sendTo, location.href);
  if (origin !== location.origin) {
    throw new Error(
      `Retouche only sends recordings to the app itself: sendTo must be a path of ${location.origin}, and "${sendTo}" is on ${origin}.`
    );
  }
  return {
    base: `${origin}${pathname.replace(/\/+$/, "")}`,
    headers: {},
    init: { credentials: "same-origin" },
  };
}

interface AddressedInit extends RequestInit {
  targetAddressSpace: "loopback";
}

// Tells Chromium the request is for this computer, which some versions want said before they ask the person.
const LOOPBACK: AddressedInit = { targetAddressSpace: "loopback" };

// A version that knows the option under older names throws on this one.
function isAccepted(init: RequestInit): boolean {
  try {
    return new Request(LISTEN_ORIGIN, init) instanceof Request;
  } catch {
    return false;
  }
}

export function listenerReceiver(token: string | null): Receiver {
  return {
    base: LISTEN_ORIGIN,
    headers: token === null ? {} : { authorization: `Bearer ${token}` },
    init: { credentials: "omit", ...(isAccepted(LOOPBACK) && LOOPBACK) },
  };
}

async function deliver(
  receiver: Receiver,
  { body, path, signal, type }: Delivery
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${receiver.base}${path}`, {
      ...receiver.init,
      body,
      headers: {
        ...receiver.headers,
        "content-type": type,
        [LIVE_HEADER]: "1",
      },
      method: "POST",
      signal: AbortSignal.any([signal, AbortSignal.timeout(ANSWER_WITHIN_MS)]),
    });
  } catch (error) {
    throw new ReceiverError("Nothing answered.", null, error);
  }
  if (!response.ok) {
    throw new ReceiverError(`Answered ${response.status}.`, response.status);
  }
  return response;
}

async function answerAs<Schema extends z.ZodType>(
  response: Response,
  schema: Schema
): Promise<z.infer<Schema>> {
  const body: unknown = await response.json().catch(() => null);
  const answer = schema.safeParse(body);
  if (!answer.success) {
    throw new ReceiverError(
      "Something else than Retouche answered.",
      response.status,
      answer.error
    );
  }
  return answer.data;
}

export async function sendSession(
  receiver: Receiver,
  session: LiveSession,
  signal: AbortSignal
): Promise<LiveReceipt> {
  const response = await deliver(receiver, {
    body: JSON.stringify(session),
    path: liveSessionPath(session.id),
    signal,
    type: "application/json",
  });
  return await answerAs(response, liveReceiptSchema);
}

export async function sendShot(
  receiver: Receiver,
  { image, session, shot }: { image: Blob; session: string; shot: string },
  signal: AbortSignal
): Promise<void> {
  await deliver(receiver, {
    body: image,
    path: liveShotPath(session, shot),
    signal,
    type: LIVE_SHOT_TYPE,
  });
}

/** What the app's route can turn speech into text with. */
export async function offeredTranscribers(
  receiver: Receiver,
  signal: AbortSignal
): Promise<ListedTranscriber[]> {
  const response = await deliver(receiver, {
    body: "",
    path: "/transcribers",
    signal,
    type: "application/json",
  });
  const { transcribers } = await answerAs(response, voiceTranscribersSchema);
  return transcribers;
}

/** What the app's route shows of the source behind `stamps`. */
export async function elementCode(
  receiver: Receiver,
  stamps: (string | null)[],
  signal: AbortSignal
): Promise<LiveCode> {
  const response = await deliver(receiver, {
    body: JSON.stringify({ stamps }),
    path: "/code",
    signal,
    type: "application/json",
  });
  return await answerAs(response, liveCodeSchema);
}

export async function sendClip(
  receiver: Receiver,
  clip: Blob,
  signal: AbortSignal
): Promise<VoiceTranscript> {
  const response = await deliver(receiver, {
    body: clip,
    path: "/transcript",
    signal,
    type: clip.type,
  });
  return await answerAs(response, voiceTranscriptSchema);
}

/** Trades the one-time code `retouche listen` printed for the token of this page. */
export async function pairWithListener(
  code: string,
  signal: AbortSignal
): Promise<string> {
  const response = await deliver(listenerReceiver(null), {
    body: JSON.stringify({ code }),
    path: "/pair",
    signal,
    type: "application/json",
  });
  const { token } = await answerAs(response, livePairAnswerSchema);
  return token;
}
