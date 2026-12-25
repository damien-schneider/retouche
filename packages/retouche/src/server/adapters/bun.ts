import { readFile } from "node:fs/promises";

import { ROUTE_BASE } from "../../protocol";
import { type StampOptions, stampSource } from "../../stamp/stamp-source";
import { STAMPED_FILE } from "../../stamp/stamped-files";
import { machineAddresses, rejectOtherMachine } from "../guard/request-guard";
import { createProcessRouteHandler } from "../handler";
import type { ServerOptions } from "../options";

export type { StampOptions } from "../../stamp/stamp-source";
export type { ServerOptions } from "../options";

export interface BunServer {
  readonly development: boolean;
  readonly requestIP: (request: Request) => { address: string } | null;
  readonly timeout: (request: Request, seconds: number) => void;
}

export type BunRouteHandler = (
  request: Request,
  server: BunServer
) => Promise<Response>;

interface BunLoaded {
  contents: string;
  loader: "jsx" | "tsx";
}

/** The part of Bun's own plugin type this one uses. */
export interface BunStampPlugin {
  name: string;
  setup: (build: {
    onLoad: (
      constraints: { filter: RegExp },
      load: (file: { path: string }) => Promise<BunLoaded | undefined>
    ) => void;
  }) => void;
}

const BUN_ROUTE = `${ROUTE_BASE}/*` as const;

async function stampedModule(
  path: string,
  options: StampOptions
): Promise<BunLoaded | undefined> {
  const stamped = stampSource(await readFile(path, "utf-8"), path, options);
  return stamped === null
    ? undefined
    : {
        contents: stamped.code,
        loader: path.endsWith(".tsx") ? "tsx" : "jsx",
      };
}

/** Marks every element of a production build with the source line it comes from, for live recordings. */
export function retoucheStamps(options: StampOptions = {}): BunStampPlugin {
  return {
    name: "retouche-stamps",
    setup: (build) => {
      build.onLoad(
        { filter: STAMPED_FILE },
        async ({ path }) => await stampedModule(path, options)
      );
    },
  };
}

export function retoucheRoutes(
  options: ServerOptions = {}
): Record<typeof BUN_ROUTE, BunRouteHandler> {
  const handler = createProcessRouteHandler(options);
  const serve: BunRouteHandler = async (request, server) => {
    if (!server.development) {
      return new Response(null, { status: 404 });
    }
    // Bun cuts a connection silent for 10 seconds, and an agent often takes longer to answer.
    server.timeout(request, 0);
    return (
      rejectOtherMachine(
        server.requestIP(request)?.address,
        machineAddresses()
      ) ?? (await handler(request))
    );
  };
  return { [BUN_ROUTE]: serve };
}
