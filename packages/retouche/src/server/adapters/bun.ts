import { ROUTE_BASE } from "../../protocol";
import { machineAddresses, rejectOtherMachine } from "../guard/request-guard";
import { createProcessRouteHandler } from "../handler";
import type { ServerOptions } from "../options";

export type { ServerOptions } from "../options";

export interface BunServer {
  readonly development: boolean;
  readonly requestIP: (request: Request) => { address: string } | null;
}

export type BunRouteHandler = (
  request: Request,
  server: BunServer
) => Promise<Response>;

const BUN_ROUTE = `${ROUTE_BASE}/*` as const;

export function retoucheRoutes(
  options: ServerOptions = {}
): Record<typeof BUN_ROUTE, BunRouteHandler> {
  const handler = createProcessRouteHandler(options);
  const serve: BunRouteHandler = async (request, server) => {
    if (!server.development) {
      return new Response(null, { status: 404 });
    }
    return (
      rejectOtherMachine(
        server.requestIP(request)?.address,
        machineAddresses()
      ) ?? (await handler(request))
    );
  };
  return { [BUN_ROUTE]: serve };
}
