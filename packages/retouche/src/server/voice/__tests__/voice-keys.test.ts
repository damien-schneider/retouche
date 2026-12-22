// @vitest-environment node
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { bypass, http } from "msw";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { network } from "../../../client/testing/network";
import { type ListedTranscriber, statusSchema } from "../../../protocol";
import {
  type VoiceKeyRequest,
  voiceTranscriptSchema,
} from "../../../voice/transcription-wire";
import { createRouteHandler, type RouteHandler } from "../../handler";
import {
  type EndpointAnswer,
  type FakeEndpoint,
  formOf,
  startEndpoint,
} from "./endpoint-fixture";
import { IS_WINDOWS } from "./platform";
import {
  errorFrom,
  routeRequest,
  sandboxEnv,
  VOICE_STATUS,
} from "./voice-fixture";

const sandbox = mkdtempSync(join(tmpdir(), "retouche-voice-keys-"));
const endpoints: FakeEndpoint[] = [];
const HEARD: EndpointAnswer = {
  body: { text: "the badge is too small" },
  status: 200,
};
const REFUSED: EndpointAnswer = {
  body: { error: { message: "Invalid API Key" } },
  status: 401,
};
const PROVIDER_API = /^https:\/\/api\.(?:groq\.com\/openai|openai\.com)\/v1/;

afterAll(async () => {
  await Promise.all(
    endpoints.map(async (endpoint) => {
      await endpoint.close();
    })
  );
  rmSync(sandbox, { force: true, recursive: true });
});

async function providersAnswering(
  answer: EndpointAnswer
): Promise<FakeEndpoint> {
  const endpoint = await startEndpoint(answer);
  endpoints.push(endpoint);
  network.use(
    http.all(PROVIDER_API, async ({ request }) => {
      const url = request.url.replace(PROVIDER_API, endpoint.baseUrl);
      return await fetch(bypass(new Request(url, request)));
    })
  );
  return endpoint;
}

function folder(name: string): string {
  return mkdtempSync(join(sandbox, `${name}-`));
}

function handlerFor(
  env: Record<string, string>,
  root: string = folder("project")
): RouteHandler {
  return createRouteHandler({ root }, { ...sandboxEnv(sandbox), ...env });
}

async function keyedTranscribersOf(
  handler: RouteHandler
): Promise<ListedTranscriber[]> {
  const response = await handler(routeRequest(VOICE_STATUS));
  return statusSchema
    .parse(await response.json())
    .transcribers.filter(({ source }) => source !== "local");
}

function keyRequest(body: VoiceKeyRequest): Request {
  return routeRequest("/voice/key", body);
}

function transcriptRequest(transcriber: string): Request {
  return routeRequest("/voice/transcript", {
    audio: `data:audio/webm;base64,${Buffer.from([1, 2, 3]).toString("base64")}`,
    transcriber,
  });
}

describe("speech-to-text keys already on this computer", () => {
  it("offers each provider whose key is in the environment, naming the variable", async () => {
    await expect(
      keyedTranscribersOf(
        handlerFor({ GROQ_API_KEY: "gsk-env", OPENAI_API_KEY: " " })
      )
    ).resolves.toStrictEqual([
      { id: "groq", keyEnv: "GROQ_API_KEY", name: "Groq", source: "env" },
    ]);
  });
});

describe("a key saved from the overlay", () => {
  it("is checked with the provider, then offered in every project and never sent back", async () => {
    const endpoint = await providersAnswering(HEARD);
    const env = { XDG_CONFIG_HOME: folder("config") };
    const response = await handlerFor(env)(
      keyRequest({ key: " gsk-saved ", provider: "groq" })
    );

    expect(response.status).toBe(200);
    await expect(response.text()).resolves.not.toContain("gsk-saved");
    expect(endpoint.received.map(({ path }) => path)).toStrictEqual([
      "/v1/models",
    ]);
    expect(endpoint.received[0]?.headers.authorization).toBe(
      "Bearer gsk-saved"
    );
    await expect(keyedTranscribersOf(handlerFor(env))).resolves.toStrictEqual([
      { id: "groq", name: "Groq", source: "saved" },
    ]);
  });

  it("is refused when the provider rejects it, and nothing is kept", async () => {
    await providersAnswering(REFUSED);
    const env = { XDG_CONFIG_HOME: folder("config") };
    const handler = handlerFor(env);
    const response = await handler(
      keyRequest({ key: "gsk-typo", provider: "groq" })
    );

    await expect(errorFrom(response)).resolves.toContain("Groq");
    await expect(keyedTranscribersOf(handler)).resolves.toStrictEqual([]);
    expect(existsSync(join(env.XDG_CONFIG_HOME, "retouche"))).toBeFalsy();
  });
});

describe("keys saved side by side", () => {
  it("keeps both keys when two are saved at the same moment", async () => {
    await providersAnswering(HEARD);
    const env = { XDG_CONFIG_HOME: folder("config") };
    const handler = handlerFor(env);
    await Promise.all([
      handler(keyRequest({ key: "gsk-saved", provider: "groq" })),
      handler(keyRequest({ key: "sk-saved", provider: "openai" })),
    ]);

    const listed = await keyedTranscribersOf(handlerFor(env));
    expect(listed.map(({ id, source }) => ({ id, source }))).toStrictEqual([
      { id: "groq", source: "saved" },
      { id: "openai", source: "saved" },
    ]);
  });

  // Windows keeps the user's own folders private without file modes.
  it.skipIf(IS_WINDOWS)(
    "closes a keys file that others could read before keeping a key in it",
    async () => {
      await providersAnswering(HEARD);
      const env = { XDG_CONFIG_HOME: folder("config") };
      const own = join(env.XDG_CONFIG_HOME, "retouche");
      mkdirSync(own);
      writeFileSync(join(own, "keys.json"), "{}\n", { mode: 0o644 });
      chmodSync(join(own, "keys.json"), 0o644);
      await handlerFor(env)(keyRequest({ key: "gsk-saved", provider: "groq" }));

      const saved = statSync(join(own, "keys.json"));
      expect(saved.mode.toString(8)).toMatch(/600$/);
    }
  );
});

function keysFile(text: string) {
  const config = folder("config");
  const file = join(config, "retouche", "keys.json");
  mkdirSync(join(config, "retouche"));
  writeFileSync(file, text);
  return { env: { XDG_CONFIG_HOME: config }, file };
}

describe("saving a key into a file that holds more", () => {
  it("keeps the keys it doesn't know and the ones beside a broken one", async () => {
    await providersAnswering(HEARD);
    const { env, file } = keysFile(
      JSON.stringify({ groq: "", newcomer: "nk-1", openai: "sk-old" })
    );
    const handler = handlerFor(env);
    const before = await keyedTranscribersOf(handler);
    await handler(keyRequest({ key: "gsk-saved", provider: "groq" }));

    expect(before.map(({ id }) => id)).toStrictEqual(["openai"]);
    expect(JSON.parse(readFileSync(file, "utf-8"))).toStrictEqual({
      groq: "gsk-saved",
      newcomer: "nk-1",
      openai: "sk-old",
    });
  });

  it("leaves a file it can't read alone, and names it", async () => {
    await providersAnswering(HEARD);
    const broken = '{ "openai": "sk-old", }';
    const { env, file } = keysFile(broken);
    const refused = await handlerFor(env)(
      keyRequest({ key: "gsk-saved", provider: "groq" })
    );

    await expect(errorFrom(refused)).resolves.toContain(file);
    expect(readFileSync(file, "utf-8")).toBe(broken);
  });

  it("asks to copy a key again when it picked up a hidden character", async () => {
    await providersAnswering(HEARD);
    const refused = await handlerFor({ XDG_CONFIG_HOME: folder("config") })(
      keyRequest({ key: "gsk-\u200Bsaved", provider: "groq" })
    );

    await expect(errorFrom(refused)).resolves.toContain("copy it again");
  });
});

describe("listening through a saved key", () => {
  it("transcribes with the provider's model, ahead of the key in the environment", async () => {
    const endpoint = await providersAnswering(HEARD);
    const handler = handlerFor({
      GROQ_API_KEY: "gsk-env",
      XDG_CONFIG_HOME: folder("config"),
    });
    await handler(keyRequest({ key: "gsk-saved", provider: "groq" }));
    const response = await handler(transcriptRequest("groq"));

    expect(voiceTranscriptSchema.parse(await response.json()).text).toBe(
      "the badge is too small"
    );
    await expect(keyedTranscribersOf(handler)).resolves.toStrictEqual([
      { id: "groq", name: "Groq", source: "saved" },
    ]);
    const sent = endpoint.received.at(-1);
    expect(sent?.path).toBe("/v1/audio/transcriptions");
    expect(sent?.headers.authorization).toBe("Bearer gsk-saved");
    const form = sent ? await formOf(sent) : new FormData();
    expect(z.string().parse(form.get("model"))).toMatch(/whisper/);
  });

  it("can be forgotten, leaving the key in the environment", async () => {
    await providersAnswering(HEARD);
    const handler = handlerFor({
      GROQ_API_KEY: "gsk-env",
      XDG_CONFIG_HOME: folder("config"),
    });
    await handler(keyRequest({ key: "gsk-saved", provider: "groq" }));
    const response = await handler(keyRequest({ key: null, provider: "groq" }));

    expect(response.status).toBe(200);
    await expect(keyedTranscribersOf(handler)).resolves.toStrictEqual([
      { id: "groq", keyEnv: "GROQ_API_KEY", name: "Groq", source: "env" },
    ]);
  });

  it("names the provider that refused it when transcribing", async () => {
    await providersAnswering(HEARD);
    const handler = handlerFor({ XDG_CONFIG_HOME: folder("config") });
    await handler(keyRequest({ key: "gsk-saved", provider: "groq" }));
    await providersAnswering(REFUSED);

    await expect(
      errorFrom(await handler(transcriptRequest("groq")))
    ).resolves.toContain("Groq");
  });
});

describe("words timed by the provider", () => {
  it("times each word said when the provider can tell", async () => {
    const timed = ["The", "badge", "is", "too", "small."].map(
      (word, index) => ({ end: index + 1.4, start: index + 1, word })
    );
    const endpoint = await providersAnswering({
      body: { text: " The badge is too small.", words: timed },
      status: 200,
    });
    const handler = handlerFor({ GROQ_API_KEY: "gsk-env" });
    const response = await handler(transcriptRequest("groq"));

    expect(
      voiceTranscriptSchema.parse(await response.json()).wordOffsetMs
    ).toStrictEqual([1000, 2000, 3000, 4000, 5000]);
    const sent = endpoint.received.at(-1);
    const form = sent ? await formOf(sent) : new FormData();
    expect(form.get("response_format")).toBe("verbose_json");
    expect(form.getAll("timestamp_granularities[]")).toStrictEqual(["word"]);
  });
});
