import {
  LIVE_HEADER,
  type LiveListing,
  liveListingSchema,
  liveSessionPath,
  type LiveSession,
  liveShotPath,
} from "../../../live/live-protocol";
import type { RouteOutcome } from "../../json-response";
import { readLiveJson, readLiveSession, readLiveShot } from "../live-body";

const TIMEOUT_MS = 20_000;

export interface RouteClientOptions {
  /** Origin and path of the app's route, without a slash at the end. */
  base: string;
  stop: AbortSignal;
  token: string;
}

function valueOf<T>(read: RouteOutcome<T>): T {
  if (!read.ok) {
    throw new Error(`Its answer can't be read: ${read.error}`);
  }
  return read.value;
}

/** Reads the app's live route. Every method throws in plain words when it can't. */
export class RouteClient {
  readonly #options: RouteClientOptions;

  constructor(options: RouteClientOptions) {
    this.#options = options;
  }

  async listing(): Promise<LiveListing> {
    const response = await this.#get("/sessions");
    if (response === null) {
      throw new Error(
        "It answered 404: there is no Retouche route at that path, or RETOUCHE_LIVE_TOKEN is not its read token."
      );
    }
    return valueOf(await readLiveJson(response, liveListingSchema));
  }

  /** Null when it is gone. */
  async session(key: string): Promise<LiveSession | null> {
    const response = await this.#get(liveSessionPath(key));
    const id = key.slice(key.indexOf(".") + 1);
    return response === null
      ? null
      : valueOf(await readLiveSession(response, id));
  }

  /** Null when the page has not sent it yet. */
  async shot(key: string, shot: string): Promise<Uint8Array | null> {
    const response = await this.#get(liveShotPath(key, shot));
    return response === null ? null : valueOf(await readLiveShot(response));
  }

  async #get(path: string): Promise<Response | null> {
    const { base, stop, token } = this.#options;
    let response: Response;
    try {
      response = await fetch(`${base}${path}`, {
        headers: { authorization: `Bearer ${token}`, [LIVE_HEADER]: "1" },
        // The token goes to the address the person typed, and nowhere else.
        redirect: "error",
        signal: AbortSignal.any([stop, AbortSignal.timeout(TIMEOUT_MS)]),
      });
    } catch (error) {
      // What went wrong is one level down: fetch itself only says that it failed.
      const cause = error instanceof Error ? (error.cause ?? error) : error;
      const reason = cause instanceof Error ? cause.message : String(cause);
      throw new Error(`No answer: ${reason}`, { cause: error });
    }
    if (response.ok) {
      return response;
    }
    await response.body?.cancel();
    if (response.status === 404) {
      return null;
    }
    throw new Error(`It answered ${response.status}.`);
  }
}
