// @vitest-environment node
import { describe, expect, it, onTestFinished, vi } from "vitest";

import type { LiveCodePlace } from "../../../live/live-protocol";
import type { LiveCodeSource } from "../route/live-code";
import { type Answered, PRICE_STAMP, sendTo } from "./live-fixture";
import { ROUTE_PATH, type RunningRoute, runningRoute } from "./route-fixture";

const PLACE: LiveCodePlace = {
  code: "<strong>12 €</strong>",
  component: "Price",
  isCut: false,
  line: 4,
  path: "src/price.tsx",
};

const TABLE = {
  format: "retouche-code",
  places: { [PRICE_STAMP]: PLACE },
  version: 1,
};

const UNKNOWN = "0123456789ab.1";

async function askCode(
  { port }: RunningRoute,
  stamps: (string | null)[] = [PRICE_STAMP],
  headers: Record<string, string | undefined> = {}
): Promise<Answered> {
  return await sendTo(port, {
    body: JSON.stringify({ stamps }),
    headers: { cookie: "anna", "sec-fetch-site": "same-origin", ...headers },
    path: `${ROUTE_PATH}/code`,
  });
}

function silenceErrors() {
  const reported = vi.spyOn(console, "error").mockImplementation(() => {});
  onTestFinished(() => {
    reported.mockRestore();
  });
  return reported;
}

const code: LiveCodeSource = async () =>
  await Promise.resolve(JSON.stringify(TABLE));

describe("the code of an element, asked by the page", () => {
  it("is answered in the order of the stamps, null for those it can't place", async () => {
    const route = await runningRoute({ code });

    const answered = await askCode(route, [null, PRICE_STAMP, UNKNOWN]);

    expect(answered.status).toBe(200);
    expect(JSON.parse(answered.text)).toStrictEqual({
      places: [null, PLACE, null],
    });
    expect(answered.headers["cache-control"]).toBe("no-store");
  });

  it("can come from a table that was imported", async () => {
    const route = await runningRoute({
      code: async () => await Promise.resolve(TABLE),
    });

    const answered = await askCode(route);

    expect(JSON.parse(answered.text)).toStrictEqual({ places: [PLACE] });
  });

  it("is not offered by a route that was given none", async () => {
    const answered = await askCode(await runningRoute());

    expect(JSON.parse(answered.text)).toStrictEqual({ places: null });
  });

  it.each([
    ["someone who is not signed in", { cookie: undefined }],
    ["another site", { "sec-fetch-site": "cross-site" }],
    ["a form, which can't set the header", { "x-retouche-live": undefined }],
  ])("is never given to %s", async (_, headers) => {
    const read = vi.fn<LiveCodeSource>(code);
    const route = await runningRoute({ code: read });

    const answered = await askCode(route, [PRICE_STAMP], headers);

    expect(answered.status).toBe(404);
    expect(answered.text).not.toContain("price");
    expect(read).not.toHaveBeenCalled();
  });

  it("refuses what is no stamp, and too many of them", async () => {
    const route = await runningRoute({ code });

    const path = await askCode(route, ["../../etc/passwd"]);
    const many = await askCode(
      route,
      Array.from({ length: 6 }, () => PRICE_STAMP)
    );

    expect([path.status, many.status]).toStrictEqual([400, 400]);
  });
});

describe("a table that can't be read", () => {
  it("is reported on the server alone, and read again on the next request", async () => {
    const reported = silenceErrors();
    const read = vi
      .fn<LiveCodeSource>(code)
      .mockRejectedValueOnce(new Error("ENOENT: /var/task/secret-folder"));
    const route = await runningRoute({ code: read });

    const failed = await askCode(route);
    const answered = await askCode(route);
    await askCode(route);

    expect(failed.status).toBe(500);
    expect(failed.text).not.toContain("secret-folder");
    expect(reported).toHaveBeenCalledOnce();
    expect(JSON.parse(answered.text)).toStrictEqual({ places: [PLACE] });
    expect(read).toHaveBeenCalledTimes(2);
  });

  it.each(["not json", "{}"])("is refused when it holds %s", async (text) => {
    silenceErrors();
    const route = await runningRoute({
      code: async () => await Promise.resolve(text),
    });

    const answered = await askCode(route);

    expect(answered.status).toBe(500);
  });
});
