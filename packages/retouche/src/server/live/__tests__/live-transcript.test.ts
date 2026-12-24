// @vitest-environment node
import { bypass, http } from "msw";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { z } from "zod";

import { network } from "../../../client/testing/network";
import { LIVE_MAX_CLIP_BYTES } from "../../../live/live-protocol";
import {
  voiceTranscribersSchema,
  voiceTranscriptSchema,
} from "../../../voice/transcription-wire";
import {
  type EndpointAnswer,
  type FakeEndpoint,
  formOf,
  startEndpoint,
} from "../../voice/__tests__/endpoint-fixture";
import { type Answered, sendTo } from "./live-fixture";
import { ROUTE_PATH, type RunningRoute, runningRoute } from "./route-fixture";

const KEY = "site-secret-key";
const CLIP = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4]);
const PROVIDER_API =
  /^https:\/\/api\.(?:groq\.com\/openai|mistral\.ai|openai\.com)\/v1/;
const HEARD: EndpointAnswer = {
  body: { text: "make this button blue" },
  status: 200,
};

type Headers = Record<string, string | undefined>;

const STAFF = {
  cookie: "anna",
  "sec-fetch-site": "same-origin",
} satisfies Headers;

async function providerAnswering(
  answer: EndpointAnswer
): Promise<FakeEndpoint> {
  const endpoint = await startEndpoint(answer);
  onTestFinished(async () => {
    await endpoint.close();
  });
  network.use(
    http.all(PROVIDER_API, async ({ request }) => {
      const url = request.url.replace(PROVIDER_API, endpoint.baseUrl);
      return await fetch(bypass(new Request(url, request)));
    })
  );
  return endpoint;
}

async function postClip(
  { port }: RunningRoute,
  headers: Headers = {},
  body = CLIP
): Promise<Answered> {
  return await sendTo(port, {
    body,
    headers: { ...STAFF, "content-type": "audio/webm;codecs=opus", ...headers },
    path: `${ROUTE_PATH}/transcript`,
  });
}

async function askTranscribers(
  { port }: RunningRoute,
  headers: Headers = {}
): Promise<Answered> {
  return await sendTo(port, {
    headers: { ...STAFF, ...headers },
    path: `${ROUTE_PATH}/transcribers`,
  });
}

const mistral = { apiKey: KEY, provider: "mistral" } as const;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("speech turned into text by the app's route", () => {
  it("answers what the provider heard, and keeps the key on the server", async () => {
    const provider = await providerAnswering(HEARD);
    const route = await runningRoute({ transcriber: mistral });

    const offered = await askTranscribers(route);
    const heard = await postClip(route);

    expect(
      voiceTranscribersSchema.parse(JSON.parse(offered.text)).transcribers
    ).toStrictEqual([{ id: "mistral", name: "Mistral", source: "config" }]);
    expect(voiceTranscriptSchema.parse(JSON.parse(heard.text))).toStrictEqual({
      text: "make this button blue",
    });
    expect(provider.received[0]?.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(JSON.stringify([offered, heard])).not.toContain(KEY);
  });

  // Mistral's realtime model, which a dev page streams to, takes no file.
  it("sends Mistral a file, for its file model, in the fields it documents", async () => {
    const provider = await providerAnswering(HEARD);
    await postClip(await runningRoute({ transcriber: mistral }));

    const [request] = provider.received;
    expect(request?.path).toBe("/v1/audio/transcriptions");
    const form = request ? await formOf(request) : new FormData();
    expect([...form.keys()].toSorted()).toStrictEqual(["file", "model"]);
    expect(form.get("model")).toBe("voxtral-mini-transcribe-3");
    const file = z.instanceof(File).parse(form.get("file"));
    expect(file.type).toBe("audio/webm");
    expect(file.name).toMatch(/\.webm$/);
    expect(Buffer.from(await file.arrayBuffer())).toStrictEqual(CLIP);
  });

  it("passes on when each word was said, from a provider that times them", async () => {
    await providerAnswering({
      body: {
        text: "make it blue",
        words: [
          { start: 0.1, word: "make" },
          { start: 0.4, word: "it" },
          { start: 0.6, word: "blue" },
        ],
      },
      status: 200,
    });
    const route = await runningRoute({
      transcriber: { apiKey: KEY, provider: "groq" },
    });
    const { text } = await postClip(route);
    expect(
      voiceTranscriptSchema.parse(JSON.parse(text)).wordOffsetMs
    ).toHaveLength(3);
  });
});

describe("who may spend the key", () => {
  it.each([
    ["nobody signed in", { cookie: undefined }],
    ["another site", { "sec-fetch-site": "cross-site" }],
    ["a form, which can't set the header", { "x-retouche-live": undefined }],
  ])("answers 404 to %s", async (_name, headers) => {
    const provider = await providerAnswering(HEARD);
    const route = await runningRoute({ transcriber: mistral });

    const answers = [
      await postClip(route, headers),
      await askTranscribers(route, headers),
    ];
    expect(answers.map(({ status }) => status)).toStrictEqual([404, 404]);
    expect(provider.received).toStrictEqual([]);
  });

  it.each([
    ["no transcriber", undefined],
    ["a key that is not set", { apiKey: undefined, provider: "mistral" }],
    ["a blank key", { apiKey: "  ", provider: "mistral" }],
  ] as const)("offers nothing with %s", async (_name, transcriber) => {
    const provider = await providerAnswering(HEARD);
    const route = await runningRoute({ transcriber });

    const offered = await askTranscribers(route);
    const refused = await postClip(route);
    expect(JSON.parse(offered.text)).toStrictEqual({ transcribers: [] });
    expect(refused.status).toBe(404);
    expect(provider.received).toStrictEqual([]);
  });
});

describe("speech the route can't turn into text", () => {
  it("tells the app why, and the page only that it failed", async () => {
    const log = vi.spyOn(console, "error").mockReturnValue();
    await providerAnswering({
      body: { error: { message: "Invalid API Key" } },
      status: 401,
    });
    const answer = await postClip(await runningRoute({ transcriber: mistral }));

    expect(answer.status).toBe(502);
    expect(answer.text).not.toContain("Mistral");
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining("Mistral refused the API key")
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain(KEY);
  });

  it("refuses what is not audio, and a clip too large to send on", async () => {
    const provider = await providerAnswering(HEARD);
    const route = await runningRoute({ transcriber: mistral });

    const text = await postClip(route, { "content-type": "text/plain" });
    const large = await postClip(
      route,
      {},
      Buffer.alloc(LIVE_MAX_CLIP_BYTES + 1)
    );

    expect(text.status).toBe(415);
    expect(large.status).toBe(413);
    expect(provider.received).toStrictEqual([]);
  });
});
