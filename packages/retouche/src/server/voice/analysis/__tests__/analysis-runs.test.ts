// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import {
  type BuiltInAgentId,
  ENDPOINTS,
  VOICE_MAX_IMAGES,
  type VoiceAnalysisPreview,
  voiceAnalysisPreviewSchema,
  type VoiceSession,
} from "../../../../protocol";
import type { RouteHandler } from "../../../handler";
import {
  type AgentHandler,
  agentHandler,
  analyzedSession,
  codexReply,
  createSession,
  errorFrom,
  type FakeReply,
  feedbackItem as item,
  recordedSession,
  refusalFrom,
  routeRequest,
} from "../../__tests__/voice-fixture";
import { analysisResponse } from "../analysis-stream";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-analysis-runs-"));

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

const LATER = {
  endMs: 9000,
  id: "p3",
  momentIds: ["m2"],
  page: "/",
  startMs: 7000,
  text: "and the button under it is too small",
};

function handlerWith(agent: BuiltInAgentId, reply: FakeReply): AgentHandler {
  return agentHandler(sandbox, agent, reply);
}

async function analyze(
  handler: RouteHandler,
  session: string,
  images = VOICE_MAX_IMAGES
): Promise<VoiceSession> {
  return await analyzedSession(
    await handler(
      routeRequest(ENDPOINTS.voiceAnalysis, { agent: "codex", images, session })
    )
  );
}

async function saidLater(
  handler: RouteHandler,
  session: VoiceSession
): Promise<void> {
  const [pointed] = session.moments;
  const moments = pointed ? [{ ...pointed, atMs: 7500, id: "m2" }] : [];
  await handler(
    routeRequest(ENDPOINTS.voiceSession, {
      id: session.id,
      kind: "record",
      moments,
      passages: [LATER],
    })
  );
}

async function previewOf(
  handler: RouteHandler,
  query: string
): Promise<Response> {
  return await handler(routeRequest(`${ENDPOINTS.voiceAnalysis}?${query}`));
}

async function previewFrom(response: Response): Promise<VoiceAnalysisPreview> {
  expect(response.status).toBe(200);
  return voiceAnalysisPreviewSchema.parse(await response.json());
}

describe("an analysis run after an earlier one", () => {
  it("sends only what was said since, with the sentence before it", async () => {
    const { fake, handler } = handlerWith(
      "codex",
      codexReply({ items: [item({})] })
    );
    const recorded = await recordedSession(handler);
    await analyze(handler, recorded.id);
    await saidLater(handler, recorded);
    await analyze(handler, recorded.id);

    const sent = fake.calls()[1]?.stdin ?? "";
    expect(sent).toContain("too small");
    expect(sent).toContain("cramped");
    expect(sent).not.toContain("too loud");
  });
});

describe("the cards an answer changes", () => {
  it("keeps the cards an answer leaves out", async () => {
    const first = handlerWith("codex", codexReply({ items: [item({})] }));
    const recorded = await recordedSession(first.handler);
    const before = await analyze(first.handler, recorded.id);
    await saidLater(first.handler, recorded);
    const added = item({ moment: "M2", passages: ["P3"], title: "Grow it" });
    const second = handlerWith("codex", codexReply({ items: [added] }));
    const after = await analyze(second.handler, recorded.id);

    expect(after.feedback).toMatchObject([
      { id: before.feedback[0]?.id, title: "Fix the title" },
      { momentId: "m2", passageIds: ["p3"], title: "Grow it" },
    ]);
  });

  it("takes back the cards the answer removes, never a dismissed one", async () => {
    const footer = item({ moment: null, passages: ["P2"], title: "Footer" });
    const first = handlerWith(
      "codex",
      codexReply({ items: [item({}), footer] })
    );
    const { id } = await recordedSession(first.handler);
    const analyzed = await analyze(first.handler, id);
    const feedbackId = analyzed.feedback[1]?.id ?? "";
    await first.handler(
      routeRequest(ENDPOINTS.voiceSession, { feedbackId, id, kind: "dismiss" })
    );
    const second = handlerWith(
      "codex",
      codexReply({ items: [], removed: ["F1", "F2"] })
    );
    const after = await analyze(second.handler, id);

    expect(after.feedback).toStrictEqual([]);
    expect(after.dismissed.map((entry) => entry.id)).toStrictEqual([
      feedbackId,
    ]);
  });
});

describe("the id of a new card", () => {
  it("is never one an earlier card had, so an agent applying cards sees it", async () => {
    const first = handlerWith("codex", codexReply({ items: [item({})] }));
    const recorded = await recordedSession(first.handler);
    const before = await analyze(first.handler, recorded.id);
    const second = handlerWith(
      "codex",
      codexReply({ items: [], removed: ["F1"] })
    );
    await saidLater(second.handler, recorded);
    const emptied = await analyze(second.handler, recorded.id);
    const third = handlerWith("codex", codexReply({ items: [item({})] }));
    const after = await analyze(third.handler, recorded.id);

    expect(emptied.feedback).toStrictEqual([]);
    expect(after.feedback).toHaveLength(1);
    expect(after.feedback[0]?.id).not.toBe(before.feedback[0]?.id);
  });
});

describe("a run that breaks", () => {
  it("ends with a line saying why", async () => {
    const response = analysisResponse(async (onStep) => {
      onStep({ kind: "model", model: "sonnet" });
      throw new Error("ENOSPC: no space left on device");
    });

    await expect(refusalFrom(response, 500)).resolves.toContain(
      "no space left on device"
    );
  });
});

describe("the runs a session keeps", () => {
  it("records each finished run with what it sent, failed ones included", async () => {
    const working = handlerWith("codex", codexReply({ items: [item({})] }));
    const { id } = await recordedSession(working.handler);
    const first = await analyze(working.handler, id);
    const failing = handlerWith("codex", { stdout: ["{}"] });
    const second = await analyze(failing.handler, id, 0);

    expect(first.analysis.runs).toMatchObject([
      { agent: { id: "codex" }, images: 1, passages: 2 },
    ]);
    expect(second.analysis.error).toStrictEqual(expect.any(String));
    expect(second.analysis.runs).toMatchObject([
      { images: 1, passages: 2 },
      { agent: { id: "codex" }, images: 0, passages: 2 },
    ]);
  });
});

describe("previewing the next analysis run", () => {
  it("shows exactly what the next run sends", async () => {
    const { fake, handler } = handlerWith(
      "codex",
      codexReply({ items: [item({})] })
    );
    const recorded = await recordedSession(handler);
    await analyze(handler, recorded.id);
    await saidLater(handler, recorded);
    const preview = await previewFrom(
      await previewOf(handler, `session=${recorded.id}&images=1`)
    );
    await analyze(handler, recorded.id, 1);

    expect(preview).toMatchObject({ images: ["s1"], moments: 2, passages: 2 });
    expect(preview.textTokens).toBeGreaterThan(0);
    const sent = fake.calls()[1];
    expect(sent?.stdin).toContain(preview.system);
    expect(sent?.stdin).toContain(preview.material);
    const images = sent?.args.filter((arg) => arg.startsWith("--image="));
    expect(images).toHaveLength(1);
  });

  it("has nothing to send before anything was said", async () => {
    const { handler } = handlerWith("codex", codexReply({ items: [] }));
    const { id } = await createSession(handler);
    const preview = await previewFrom(
      await previewOf(handler, `session=${id}&images=8`)
    );

    expect(preview).toMatchObject({
      images: [],
      material: "",
      moments: 0,
      passages: 0,
    });
  });

  it("refuses a malformed query and an unknown session", async () => {
    const { handler } = handlerWith("codex", codexReply({ items: [] }));
    const { id } = await createSession(handler);
    const tooMany = await previewOf(handler, `session=${id}&images=9`);
    const unknown = await previewOf(
      handler,
      "session=20240101-000000-abcd&images=2"
    );

    expect(tooMany.status).toBe(400);
    await expect(errorFrom(tooMany)).resolves.toStrictEqual(expect.any(String));
    expect(unknown.status).toBe(404);
  });
});
