import type { ServerResponse } from "node:http";

import { type Connect, loadEnv, type Plugin } from "vite";

import { ROUTE_BASE } from "../../protocol";
import { type StampOptions, stampSource } from "../../stamp/stamp-source";
import { INSTALLED_PACKAGE, STAMPED_FILE } from "../../stamp/stamped-files";
import { machineAddresses, rejectOtherMachine } from "../guard/request-guard";
import { createRouteHandler, type RouteHandler } from "../handler";
import { appEnvs, type ServerOptions } from "../options";
import { sendWebResponse, toWebRequest } from "./node-http";

export type { StampOptions } from "../../stamp/stamp-source";
export type { ServerOptions } from "../options";

const QUERY = /\?.*$/u;

interface Exchange {
  next: Connect.NextFunction;
  request: Connect.IncomingMessage;
  response: ServerResponse;
}

async function answer(
  handler: RouteHandler,
  exchange: Exchange
): Promise<Response> {
  const { request, response } = exchange;
  const otherMachine = rejectOtherMachine(
    request.socket.remoteAddress,
    machineAddresses()
  );
  if (otherMachine) {
    return otherMachine;
  }
  const webRequest = await toWebRequest(request, response);
  return webRequest instanceof Request ? await handler(webRequest) : webRequest;
}

async function serveRequest(
  handler: RouteHandler,
  exchange: Exchange
): Promise<void> {
  try {
    await sendWebResponse(await answer(handler, exchange), exchange.response);
  } catch (error) {
    const { response } = exchange;
    if (response.destroyed) {
      // The browser left mid-request, a reload during an upload: nobody waits for an answer.
      return;
    }
    if (response.headersSent) {
      // Vite would end the half-sent answer with its HTML error page.
      response.destroy();
    }
    exchange.next(error);
  }
}

export function retouche(options: ServerOptions = {}): Plugin {
  let handler: RouteHandler | null = null;

  return {
    apply: "serve",
    configResolved(config) {
      const { env, spawnEnv } = appEnvs(
        { ...process.env, ...loadEnv(config.mode, config.envDir, "") },
        {
          folders: config.envDir === false ? [] : [config.envDir],
          mode: config.mode,
        },
        options
      );
      handler = createRouteHandler(
        {
          ...options,
          root: options.root ?? config.root,
          urlBase: config.base,
        },
        env,
        spawnEnv
      );
    },
    configureServer(server) {
      server.middlewares.use(ROUTE_BASE, (request, response, next) => {
        if (handler === null) {
          next();
          return;
        }
        void serveRequest(handler, { next, request, response });
      });
    },
    name: "retouche",
  };
}

/** Marks every element of a production build with the source line it comes from, for live recordings. */
export function retoucheStamps(options: StampOptions = {}): Plugin {
  return {
    apply: "build",
    enforce: "pre",
    name: "retouche-stamps",
    transform: {
      // Vite before 6.3 ignores this filter: stampSource checks the file again.
      filter: { id: { exclude: INSTALLED_PACKAGE, include: STAMPED_FILE } },
      handler: (code, id) => stampSource(code, id.replace(QUERY, ""), options),
      // A stamp names the file as written, so it comes before every plugin that rewrites it.
      order: "pre",
    },
  };
}
