// @vitest-environment node
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { network } from "../../client/testing/network";
import {
  ENDPOINTS,
  REQUEST_HEADER,
  RETOUCHE_PACKAGE,
  RETOUCHE_VERSION,
  ROUTE_BASE,
  releaseSchema,
} from "../../protocol";
import { createRouteHandler, type RouteHandler } from "../handler";
import { APP_ORIGIN, PAIR_TOKEN } from "./route-pairing";

const DIST_TAGS = `https://registry.npmjs.org/-/package/${RETOUCHE_PACKAGE}/dist-tags`;

const [major = 0, minor = 0, patch = 0] =
  RETOUCHE_VERSION.split(".").map(Number);

// Returns how many times npm was asked.
function npmAnswers(answer: () => Response): () => number {
  let asked = 0;
  network.use(
    http.get(DIST_TAGS, () => {
      asked += 1;
      return answer();
    })
  );
  return () => asked;
}

function npmLatest(latest: string): () => number {
  return npmAnswers(() =>
    HttpResponse.json({ latest, next: `${major + 9}.0.0-beta.0` })
  );
}

async function updateOffered(
  handler: RouteHandler = createRouteHandler({}, {})
): Promise<string | null> {
  const response = await handler(
    new Request(`${APP_ORIGIN}${ROUTE_BASE}${ENDPOINTS.release}`, {
      headers: {
        [REQUEST_HEADER]: PAIR_TOKEN,
        "sec-fetch-site": "same-origin",
      },
    })
  );
  return releaseSchema.parse(await response.json()).update;
}

describe("telling the overlay a newer Retouche is out", () => {
  it.each([
    // Read as text, the longer patch would sort before the running one.
    `${major}.${minor}.${patch + 10}`,
    `${major + 1}.0.0`,
  ])("offers %s when npm's latest tag points to it", async (latest) => {
    npmLatest(latest);

    await expect(updateOffered()).resolves.toBe(latest);
  });

  it.each([RETOUCHE_VERSION, `${major}.${minor}.${patch}-beta.1`, "0.0.1"])(
    "offers nothing when npm's latest is %s",
    async (latest) => {
      npmLatest(latest);

      await expect(updateOffered()).resolves.toBeNull();
    }
  );

  it("offers nothing while npm can't be reached", async () => {
    npmAnswers(() => HttpResponse.error());

    await expect(updateOffered()).resolves.toBeNull();
  });

  it("asks npm once for every page that loads within the hour", async () => {
    const npmCalls = npmLatest(`${major + 1}.0.0`);
    const handler = createRouteHandler({}, {});

    await updateOffered(handler);
    await updateOffered(handler);

    expect(npmCalls()).toBe(1);
  });
});
