import { http, HttpResponse } from "msw";
import { vi } from "vitest";

import {
  LIVE_HEADER,
  type LiveCodePlace,
  liveCodeRequestSchema,
  livePairRequestSchema,
  type LiveSession,
  liveSessionSchema,
} from "../../../../live/live-protocol";
import type { ListedTranscriber } from "../../../../protocol";
import { network } from "../../../testing/network";

/** `lost`: the request never arrives. A number: the receiver refuses with that status. */
type Answer = "lost" | number;

export interface FakeReceiver {
  /** Stamp to source. Null for a route that shows no code. */
  places: Record<string, LiveCodePlace> | null;
  /** Null for a page that connects without a code, or the one-time code that pairs it. */
  code: string | null;
  hasAgent: boolean | null;
  /** How each request is answered next, before the receiver works again. */
  next: { session: Answer[]; shot: Answer[]; transcript: Answer[] };
  /** Until it is set back to null, every request gets this. */
  outage: Answer | null;
  /** Every request, whatever became of it. */
  requests: string[];
  sessions: Map<string, LiveSession>;
  shots: Map<string, number>;
  /** What turns speech into text for the page. It hears the words the fake microphone recorded. */
  transcribers: ListedTranscriber[];
}

const TOKEN = "token-1";

const STEPS = 20;

/** Lets fake time go by in steps, as an answer takes a few turns of the real event loop to arrive. */
export async function pass(ms: number): Promise<void> {
  for (let step = 0; step < STEPS; step++) {
    await vi.advanceTimersByTimeAsync(ms / STEPS);
  }
}

function refusal(answer: Answer): Response {
  return answer === "lost"
    ? HttpResponse.error()
    : HttpResponse.json({ error: "Refused." }, { status: answer });
}

type Kind =
  | "code"
  | "pair"
  | "session"
  | "shot"
  | "transcribers"
  | "transcript";

function isPaired({ code }: FakeReceiver, request: Request): boolean {
  return (
    code === null || request.headers.get("authorization") === `Bearer ${TOKEN}`
  );
}

/** The answer to a request that is lost or refused, and null for one that gets in. */
function turnedAway(
  receiver: FakeReceiver,
  request: Request,
  kind: Kind
): Response | null {
  receiver.requests.push(kind);
  const queued =
    kind === "code" || kind === "pair" || kind === "transcribers"
      ? undefined
      : receiver.next[kind].shift();
  const answer = receiver.outage ?? queued;
  if (answer !== undefined) {
    return refusal(answer);
  }
  if (request.headers.get(LIVE_HEADER) === null) {
    return refusal(403);
  }
  return kind === "pair" || isPaired(receiver, request) ? null : refusal(401);
}

async function pairAnswer(
  receiver: FakeReceiver,
  request: Request
): Promise<Response> {
  const { code } = livePairRequestSchema.parse(await request.json());
  return code === receiver.code
    ? HttpResponse.json({ token: TOKEN })
    : refusal(401);
}

async function codeAnswer(
  { places }: FakeReceiver,
  request: Request
): Promise<Response> {
  const { stamps } = liveCodeRequestSchema.parse(await request.json());
  return HttpResponse.json({
    places:
      places &&
      stamps.map((stamp) => (stamp === null ? null : (places[stamp] ?? null))),
  });
}

async function receipt(
  receiver: FakeReceiver,
  request: Request
): Promise<Response> {
  const session = liveSessionSchema.parse(await request.json());
  receiver.sessions.set(session.id, session);
  return HttpResponse.json({
    hasAgent: receiver.hasAgent,
    missingShots: session.shots
      .map(({ id }) => id)
      .filter((id) => !receiver.shots.has(id)),
    revision: session.revision,
  });
}

async function keptShot(
  receiver: FakeReceiver,
  request: Request
): Promise<Response> {
  const id = new URL(request.url).pathname.split("/").at(-1) ?? "";
  const { byteLength } = await request.arrayBuffer();
  receiver.shots.set(id, byteLength);
  return new HttpResponse(null, { status: 204 });
}

function newReceiver(): FakeReceiver {
  return {
    code: null,
    hasAgent: null,
    next: { session: [], shot: [], transcript: [] },
    outage: null,
    places: null,
    requests: [],
    sessions: new Map(),
    shots: new Map(),
    transcribers: [],
  };
}

/** Stands in for the app's route or for `retouche listen`: the same wire, kept in memory. */
export function serveReceiver(base: string): FakeReceiver {
  const receiver = newReceiver();
  network.use(
    http.post(
      `${base}/code`,
      async ({ request }) =>
        turnedAway(receiver, request, "code") ??
        (await codeAnswer(receiver, request))
    ),
    http.post(
      `${base}/pair`,
      async ({ request }) =>
        turnedAway(receiver, request, "pair") ??
        (await pairAnswer(receiver, request))
    ),
    http.post(
      `${base}/sessions/:id`,
      async ({ request }) =>
        turnedAway(receiver, request, "session") ??
        (await receipt(receiver, request))
    ),
    http.post(
      `${base}/transcribers`,
      ({ request }) =>
        turnedAway(receiver, request, "transcribers") ??
        HttpResponse.json({ transcribers: receiver.transcribers })
    ),
    http.post(
      `${base}/transcript`,
      async ({ request }) =>
        turnedAway(receiver, request, "transcript") ??
        HttpResponse.json({ text: await request.text() })
    ),
    http.post(
      `${base}/sessions/:id/shots/:shot`,
      async ({ request }) =>
        turnedAway(receiver, request, "shot") ??
        (await keptShot(receiver, request))
    )
  );
  return receiver;
}
