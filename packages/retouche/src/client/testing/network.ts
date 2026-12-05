import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { z } from "zod";

const requestFrameSchema = z.object({ request: z.instanceof(Request) });

const page = "location" in globalThis ? location.origin : null;

const pageServesNothing =
  page === null ? [] : [http.all(`${page}/*`, () => HttpResponse.error())];

export const network = setupServer(...pageServesNothing);

export function listenOnThePage(): void {
  network.listen({
    onUnhandledFrame: ({ defaults, frame }) => {
      const parsed = requestFrameSchema.safeParse(frame.data);
      const url = parsed.success ? new URL(parsed.data.request.url) : null;
      if (url?.origin === page) {
        defaults.error();
      }
    },
  });
}
