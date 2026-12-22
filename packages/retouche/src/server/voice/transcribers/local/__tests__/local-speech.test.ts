// @vitest-environment node
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { z } from "zod";

import { statusSchema } from "../../../../../protocol";
import {
  type VoiceStream,
  type VoiceStreamRequest,
  voiceStreamSchema,
  voiceTranscribersSchema,
} from "../../../../../voice/transcription-wire";
import { createRouteHandler, type RouteHandler } from "../../../../handler";
import { IS_WINDOWS } from "../../../__tests__/platform";
import {
  errorFrom,
  routeRequest,
  sandboxEnv,
  VOICE_STATUS,
} from "../../../__tests__/voice-fixture";
import {
  fakeVoxtral,
  lastVoxtral,
  localTier,
  onAppleSilicon,
  seedTier,
  spokenPcm,
} from "./local-fixture";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-local-speech-"));
let restorePlatform = () => {};
let handler: RouteHandler = createRouteHandler({ root: sandbox }, {});
let models = "";

beforeEach(() => {
  restorePlatform = onAppleSilicon();
  const folder = mkdtempSync(join(sandbox, "user-"));
  models = join(folder, "data", "retouche", "local-speech");
  handler = createRouteHandler({ root: sandbox }, sandboxEnv(folder));
});

afterEach(async () => {
  await handler(
    routeRequest("/voice/model", { action: "delete", model: "local-small" })
  );
  await handler(
    routeRequest("/voice/model", { action: "delete", model: "local-large" })
  );
  restorePlatform();
  vi.unstubAllGlobals();
});

afterAll(() => {
  rmSync(sandbox, { force: true, recursive: true });
});

const localListing = z.array(
  z.object({
    download: z.number(),
    id: z.string(),
    source: z.string(),
    state: z.string(),
  })
);

async function localRows(): Promise<z.infer<typeof localListing>> {
  const response = await handler(routeRequest(VOICE_STATUS));
  const { transcribers } = statusSchema.parse(await response.json());
  return localListing.parse(
    transcribers.filter(({ source }) => source === "local")
  );
}

function sizeOf(id: "local-large" | "local-medium" | "local-small"): number {
  return localTier(id).parts.reduce((sum, { bytes }) => sum + bytes, 0);
}

async function streamCall(body: VoiceStreamRequest): Promise<Response> {
  return await handler(routeRequest("/voice/stream", body));
}

async function heardFrom(response: Response): Promise<VoiceStream> {
  expect(response.status).toBe(200);
  return voiceStreamSchema.parse(await response.json());
}

function opening(transcriber: string, audio: string): VoiceStreamRequest {
  return {
    action: "open",
    audio,
    phrases: [],
    sampleRate: 16_000,
    transcriber,
  };
}

function pidOf(): number {
  return Number(
    readFileSync(join(models, "nemotron-3.5-160ms", "pid"), "utf-8")
  );
}

describe("the local models offered", () => {
  it("lists the three sizes with what each needs to download, on Apple Silicon", async () => {
    await expect(localRows()).resolves.toStrictEqual([
      {
        download: sizeOf("local-small"),
        id: "local-small",
        source: "local",
        state: "missing",
      },
      {
        download: sizeOf("local-medium"),
        id: "local-medium",
        source: "local",
        state: "missing",
      },
      {
        download: sizeOf("local-large"),
        id: "local-large",
        source: "local",
        state: "missing",
      },
    ]);
  });

  it("keeps every model in one folder shared by all projects", async () => {
    const response = await handler(routeRequest(VOICE_STATUS));
    const { transcribers } = statusSchema.parse(await response.json());

    expect(
      new Set(
        transcribers.flatMap((each) =>
          each.source === "local" ? [each.folder] : []
        )
      )
    ).toStrictEqual(new Set([models]));
  });

  it("offers none on a computer that can't run them", async () => {
    restorePlatform();
    Object.defineProperty(process, "arch", { value: "x64" });
    handler = createRouteHandler({ root: sandbox }, sandboxEnv(sandbox));

    await expect(localRows()).resolves.toStrictEqual([]);
  });

  it("only asks for the large model's own weights once the medium one is here", async () => {
    seedTier(models, "local-medium");
    const [, medium, large] = await localRows();
    const weights = localTier("local-large").parts.at(-1)?.bytes;

    expect([medium?.state, large?.download]).toStrictEqual(["ready", weights]);
  });
});

describe("hearing speech with the small local model", () => {
  it("answers with the words heard so far, then the whole sentence when it ends", async () => {
    seedTier(models, "local-small");
    const { stream } = await heardFrom(
      await streamCall(opening("local-small", spokenPcm("the pricing")))
    );
    await vi.waitFor(async () => {
      const live = await heardFrom(
        await streamCall({ action: "append", audio: "", stream })
      );
      expect(live.text).toBe("the pricing");
    });
    const done = await heardFrom(
      await streamCall({
        action: "end",
        audio: spokenPcm(" card is small"),
        stream,
      })
    );

    expect(done.text).toBe("the pricing card is small");
  });

  it("asks to download the model first when it isn't here", async () => {
    const refused = await streamCall(opening("local-small", ""));

    await expect(errorFrom(refused)).resolves.toBe(
      "Download Local small first, under Listening."
    );
  });

  it("stops the model's process when the model is deleted", async () => {
    seedTier(models, "local-small");
    await heardFrom(await streamCall(opening("local-small", spokenPcm("hi"))));
    const pid = pidOf();

    await handler(
      routeRequest("/voice/model", { action: "delete", model: "local-small" })
    );

    await vi.waitFor(() => {
      expect(() => process.kill(pid, 0)).toThrow("ESRCH");
    });
    expect(existsSync(join(models, "nemotron-3.5-160ms"))).toBeFalsy();
  });
});

async function warmSmall(): Promise<Response> {
  return await handler(
    routeRequest("/voice/model", { action: "warm", model: "local-small" })
  );
}

describe("warming a local model", () => {
  it("starts it before the first word, and hears through that same process", async () => {
    seedTier(models, "local-small");
    const warmed = await handler(
      routeRequest("/voice/model", { action: "warm", model: "local-small" })
    );
    const started = await vi.waitFor(pidOf);
    await heardFrom(await streamCall(opening("local-small", spokenPcm("hi"))));

    expect(warmed.status).toBe(200);
    expect(pidOf()).toBe(started);
  });

  it("lets it go once nobody has spoken for five minutes", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    seedTier(models, "local-small");
    await handler(
      routeRequest("/voice/model", { action: "warm", model: "local-small" })
    );
    const pid = await vi.waitFor(pidOf);
    vi.advanceTimersByTime(5 * 60_000);
    vi.useRealTimers();

    await vi.waitFor(() => {
      expect(() => process.kill(pid, 0)).toThrow("ESRCH");
    });
  });

  it("keeps hearing past five minutes when it was warmed again while it started", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    seedTier(models, "local-small");
    const opened = streamCall(opening("local-small", spokenPcm("hi")));
    // The first may reach the engine ahead of the sentence, the second never does.
    await warmSmall();
    await warmSmall();
    const { stream } = await heardFrom(await opened);
    for (let second = 0; second <= 5 * 60; second += 15) {
      vi.advanceTimersByTime(15_000);
      await heardFrom(
        await streamCall({ action: "append", audio: "", stream })
      );
    }
    const done = await heardFrom(
      await streamCall({ action: "end", audio: spokenPcm(" there"), stream })
    );
    vi.useRealTimers();

    expect(done.text).toBe("hi there");
  });
});

describe("warming a local model while another one is wanted", () => {
  it("leaves a sentence being heard by another model to finish", async () => {
    fakeVoxtral();
    seedTier(models, "local-small");
    seedTier(models, "local-large");
    const { stream } = await heardFrom(
      await streamCall(opening("local-small", spokenPcm("the pricing")))
    );
    await handler(
      routeRequest("/voice/model", { action: "warm", model: "local-large" })
    );
    const done = await heardFrom(
      await streamCall({ action: "end", audio: spokenPcm(" card"), stream })
    );

    expect(done.text).toBe("the pricing card");
  });

  it("does nothing for a model that isn't downloaded", async () => {
    const warmed = await handler(
      routeRequest("/voice/model", { action: "warm", model: "local-small" })
    );

    expect(warmed.status).toBe(200);
    expect(existsSync(join(models, "nemotron-3.5-160ms"))).toBeFalsy();
  });
});

describe("hearing speech with a Voxtral local model", () => {
  // The model runs on Apple silicon only, and Windows starts no fake of its server.
  it.skipIf(IS_WINDOWS)(
    "streams to the local server it starts with the downloaded weights",
    async () => {
      fakeVoxtral();
      seedTier(models, "local-large");
      const { stream } = await heardFrom(
        await streamCall(
          opening("local-large", Buffer.from("the pricing").toString("base64"))
        )
      );
      await lastVoxtral().ready;
      const done = await heardFrom(
        await streamCall({
          action: "end",
          audio: Buffer.from(" card").toString("base64"),
          stream,
        })
      );
      const args = z
        .array(z.string())
        .parse(
          JSON.parse(
            readFileSync(join(models, "llama-b13002", "args"), "utf-8")
          )
        );

      expect(done.text).toBe("the pricing card");
      expect(lastVoxtral().url).toMatch(
        /^ws:\/\/127\.0\.0\.1:\d+\/v1\/realtime\?intent=transcription$/
      );
      expect(args).toContain(join(models, "voxtral", "Q4_K_M.gguf"));
      expect(
        args.slice(args.indexOf("--host"), args.indexOf("--host") + 2)
      ).toStrictEqual(["--host", "127.0.0.1"]);
    }
  );
});

describe("a Node version without WebSocket", () => {
  it("is told to update before it downloads a model it can't run", async () => {
    vi.stubGlobal("WebSocket", null);
    const refused = await handler(
      routeRequest("/voice/model", { action: "download", model: "local-large" })
    );

    await expect(errorFrom(refused)).resolves.toContain("Node 22");
    expect(existsSync(models)).toBeFalsy();
  });
});

describe("deleting a local model", () => {
  it("keeps what another downloaded model needs, and answers with the new list", async () => {
    seedTier(models, "local-medium");
    seedTier(models, "local-large");

    const response = await handler(
      routeRequest("/voice/model", { action: "delete", model: "local-medium" })
    );
    const { transcribers } = voiceTranscribersSchema.parse(
      await response.json()
    );

    expect(
      transcribers.filter(({ source }) => source === "local")
    ).toMatchObject([
      { id: "local-small", state: "missing" },
      {
        download: localTier("local-medium").parts.at(-1)?.bytes,
        id: "local-medium",
        state: "missing",
      },
      { download: 0, id: "local-large", state: "ready" },
    ]);
  });
});
