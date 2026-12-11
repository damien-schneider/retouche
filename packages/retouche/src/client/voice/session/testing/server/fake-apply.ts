import {
  type ApplyLine,
  applyRequestSchema,
  type ApplyStatus,
} from "../../../../../voice/apply/apply-wire";
import type { RouteCall } from "./voice-server";

/** Edit mode as the dev route runs it, with the harness played by the test. */
export interface FakeApply {
  isEnabled: boolean;
  lines: ApplyLine[];
  // The next start fails with this, the way a harness that never starts does.
  refusal: string | null;
  run: ApplyStatus["run"];
  // Appends what the harness did; open streams get it, and an exit releases the run.
  write: (line: ApplyLine) => void;
}

export interface FakeApplyState extends FakeApply {
  readers: Set<() => void>;
}

export function fakeApply(): FakeApplyState {
  const apply: FakeApplyState = {
    isEnabled: false,
    lines: [],
    readers: new Set(),
    refusal: null,
    run: null,
    write: (line) => {
      apply.lines.push(line);
      if (line.kind === "exited") {
        apply.run = null;
      }
      for (const read of apply.readers) {
        read();
      }
    },
  };
  return apply;
}

function lineStream(apply: FakeApplyState, cursor: number): Response {
  const encoder = new TextEncoder();
  let sent = cursor > apply.lines.length ? 0 : cursor;
  const readers = { read: () => {} };
  const stream = new ReadableStream<Uint8Array>({
    cancel: () => {
      apply.readers.delete(readers.read);
    },
    start: (controller) => {
      readers.read = () => {
        for (const line of apply.lines.slice(sent)) {
          sent += 1;
          controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
          if (line.kind === "exited") {
            apply.readers.delete(readers.read);
            controller.close();
            return;
          }
        }
      };
      apply.readers.add(readers.read);
      readers.read();
    },
  });
  return new Response(stream);
}

function statusOf(apply: FakeApply): Response {
  return Response.json({ isEnabled: apply.isEnabled, run: apply.run });
}

function requested(
  apply: FakeApplyState,
  call: RouteCall,
  nameOf: (agent: string) => string
): Response {
  const request = applyRequestSchema.parse(call.body);
  const at = Date.now();
  if (request.kind === "start") {
    if (apply.refusal !== null) {
      return Response.json({ error: apply.refusal }, { status: 500 });
    }
    const agent = nameOf(request.agent);
    apply.run = { agent, startedAt: at };
    apply.lines = [];
    apply.write({ agent, at, kind: "started" });
  }
  if (request.kind === "stop") {
    apply.write({ at, end: "stopped", kind: "exited", reason: "Stopped." });
  }
  if (request.kind === "answer") {
    const { id, optionId } = request;
    apply.write({ id, kind: "answered", optionId });
  }
  return statusOf(apply);
}

export function applyRoute(
  apply: FakeApplyState,
  call: RouteCall,
  nameOf: (agent: string) => string
): Response {
  if (call.method === "POST") {
    return requested(apply, call, nameOf);
  }
  const cursor = call.search.get("cursor");
  if (cursor === null) {
    return statusOf(apply);
  }
  return apply.isEnabled
    ? lineStream(apply, Number(cursor))
    : Response.json({ error: "Edit mode is off." }, { status: 403 });
}
