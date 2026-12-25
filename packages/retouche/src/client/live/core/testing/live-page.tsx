import { act, cleanup, render } from "@testing-library/react";
import { snapdom } from "@zumer/snapdom";
import { http, HttpResponse } from "msw";
import { StrictMode, useEffect } from "react";
import { afterEach, beforeEach, vi } from "vitest";

import { network } from "../../../testing/network";
import {
  browseWith,
  fakeVoiceBrowser,
  listening,
} from "../../../voice/session/testing/voice-browser";
import {
  hover,
  press,
  upgradeButton,
  wait,
} from "../../../voice/session/testing/voice-page";
import type { Live } from "../../live";
import { emptyBrowserStorage } from "../../storage/testing/browser-storage";
import { useLive } from "../use-live";
import { useRouteTranscribers } from "../use-route-transcribers";

export const ROUTE = "/api/retouche-live";
export const STAMP = "0123456789ab.1";

let shown: Live | null = null;
let unexpected: string[] = [];
let saved: Blob[] = [];

/** Requests that no test answered. */
export function strayRequests(): string[] {
  return unexpected;
}

export function lastSaved(): Blob | undefined {
  return saved.at(-1);
}

export function live(): Live {
  if (!shown) {
    throw new Error("Nothing records on this page");
  }
  return shown;
}

function Recorder(options: Parameters<typeof useLive>[0]) {
  const current = useLive(options);
  useEffect(() => {
    shown = current;
  });
  return null;
}

function RecorderOnceOffered({ sendTo }: { sendTo: string | null }) {
  const transcribers = useRouteTranscribers(sendTo);
  return transcribers === null ? null : (
    <Recorder sendTo={sendTo} transcribers={transcribers} />
  );
}

/** A page of the deployed app, as the browser loads it. Returns what leaves it. */
export async function openPage({
  sendTo = null,
}: { sendTo?: string | null } = {}) {
  const page = render(
    <StrictMode>
      <button aria-label="Upgrade" data-rt={STAMP} type="button">
        Upgrade
      </button>
      <RecorderOnceOffered sendTo={sendTo} />
    </StrictMode>
  );
  await wait(100);
  return page.unmount;
}

/** jsdom gives every element no size, and nothing of no size shows on a screenshot. */
export function putButtonOnScreen(): void {
  vi.spyOn(upgradeButton(), "getBoundingClientRect").mockReturnValue(
    new DOMRect(10, 10, 80, 30)
  );
}

export async function record(...sentences: string[]): Promise<void> {
  await press(() => {
    live().actions.start();
  });
  await hover(upgradeButton());
  for (const sentence of sentences) {
    listening().conclude(sentence);
    await wait(2000);
  }
}

export async function stop(): Promise<void> {
  await press(() => {
    live().actions.stop();
  });
  await wait(2000);
}

/** `pagehide` is all a page hears of its end: nothing unmounts, and nothing of it runs after. */
export async function reload(options?: {
  brands?: string[];
  sendTo: string;
}): Promise<void> {
  act(() => {
    window.dispatchEvent(new Event("pagehide"));
  });
  vi.clearAllTimers();
  document.body.replaceChildren();
  fakeVoiceBrowser();
  if (options?.brands) {
    browseWith(options.brands);
  }
  watchDownloads();
  await openPage(options);
}

function watchDownloads(): void {
  vi.spyOn(URL, "createObjectURL").mockImplementation((file) => {
    if (file instanceof Blob) {
      saved.push(file);
    }
    return `blob:${saved.length}`;
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  fakeVoiceBrowser();
  emptyBrowserStorage();
  unexpected = [];
  saved = [];
  network.use(
    http.all("*", ({ request }) => {
      unexpected.push(request.url);
      return HttpResponse.error();
    })
  );
  // jsdom paints nothing.
  vi.spyOn(snapdom, "toCanvas").mockImplementation(
    async () => await Promise.resolve(document.createElement("canvas"))
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((take) => {
    take(new Blob(["jpeg bytes"], { type: "image/jpeg" }));
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  watchDownloads();
});

afterEach(async () => {
  cleanup();
  // The recording a test leaves open still writes its end.
  await wait(5000);
  shown = null;
  sessionStorage.clear();
  localStorage.clear();
  history.replaceState(null, "", "/");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
