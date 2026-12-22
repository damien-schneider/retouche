import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { Activity, useEffect, useState } from "react";
import { afterEach, beforeEach, expect, vi } from "vitest";

import {
  type CatalogAgent,
  type ListedAgent,
  type ListedTranscriber,
  RETOUCHE_VERSION,
  STATUS_MARKER,
} from "../../../../protocol";
import { probeDevRoute } from "../../../route/dev-route";
import type { DevRouteState } from "../../../route/use-dev-route";
import { useVoice } from "../../use-voice";
import type { Voice } from "../../voice";
import { serveVoiceRoute, type VoiceServer } from "./server/voice-server";
import { fakeVoiceBrowser, listening } from "./voice-browser";

let shown: Voice | null = null;
let showCode: ((mode: "hidden" | "visible") => void) | null = null;
let showSessionView: ((isShown: boolean) => void) | null = null;

function VoiceProbe({ first }: { first: DevRouteState }) {
  const [route, setRoute] = useState(first);
  const [isShown, setIsShown] = useState(true);
  useEffect(() => {
    showSessionView = setIsShown;
  }, []);
  const current = useVoice({
    components: ["PlanCard"],
    isOffered: true,
    isShown,
    refreshRoute: async () => {
      setRoute(await probeDevRoute(true));
    },
    route,
  });
  useEffect(() => {
    const probe = async () => {
      setRoute(await probeDevRoute(true));
    };
    const onFocus = () => {
      void probe();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
    };
  }, []);
  useEffect(() => {
    shown = current;
  });
  return null;
}

function PlanCard() {
  return (
    <section className="plan card">
      <h2>Pro plan</h2>
      <button className="btn btn-primary" type="button">
        Upgrade
      </button>
    </section>
  );
}

export const TRANSCRIBER: ListedTranscriber = {
  id: "configured",
  name: "Groq Whisper",
  source: "config",
};

export function readyRoute(
  agents: ListedAgent[] = [
    {
      id: "claude",
      hasSettings: false,
      kind: "command",
      name: "Claude Code",
      state: "ready",
    },
  ],
  transcribers: ListedTranscriber[] = [],
  catalog: CatalogAgent[] = []
): DevRouteState {
  return {
    kind: "ready",
    status: {
      agents,
      catalog,
      editor: "vscode",
      follow: null,
      isListing: false,
      marker: STATUS_MARKER,
      transcribers,
      version: RETOUCHE_VERSION,
    },
  };
}

function RefreshedProbe({ first }: { first: DevRouteState }) {
  const [mode, setMode] = useState<"hidden" | "visible">("visible");
  useEffect(() => {
    showCode = setMode;
  }, []);
  return (
    <Activity mode={mode}>
      <VoiceProbe first={first} />
    </Activity>
  );
}

export function showVoicePage(route: DevRouteState = readyRoute()): void {
  render(
    <>
      <PlanCard />
      <RefreshedProbe first={route} />
    </>
  );
}

export async function refreshCode(): Promise<void> {
  act(() => {
    showCode?.("hidden");
  });
  act(() => {
    showCode?.("visible");
  });
  await wait(100);
}

export async function showSession(isShown: boolean): Promise<void> {
  act(() => {
    showSessionView?.(isShown);
  });
  await wait(20);
}

export function voice(): Voice {
  if (!shown) {
    throw new Error("The voice probe has not rendered");
  }
  return shown;
}

export async function wait(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

export async function press(action: () => void): Promise<void> {
  act(action);
  await wait(20);
}

export async function startRecording(): Promise<void> {
  showVoicePage();
  await press(() => {
    voice().actions.start();
  });
}

export function upgradeButton(): HTMLElement {
  return screen.getByRole("button");
}

function pointAt(element: Element): void {
  Object.defineProperty(document, "elementsFromPoint", {
    configurable: true,
    value: () => [element, document.body, document.documentElement],
  });
}

export async function moveOver(element: Element): Promise<void> {
  pointAt(element);
  fireEvent.pointerMove(element, { clientX: 40, clientY: 30 });
  await wait(20);
}

export async function scrollUnder(
  element: Element,
  scrolled: Node = document
): Promise<void> {
  pointAt(element);
  fireEvent.scroll(scrolled);
  await wait(20);
}

export async function hover(element: Element): Promise<void> {
  await moveOver(element);
  await wait(380);
}

export async function click(element: Element): Promise<void> {
  pointAt(element);
  fireEvent.click(element, { clientX: 40, clientY: 30 });
  await wait(20);
}

export async function recordSaying(...sentences: string[]): Promise<void> {
  await startRecording();
  for (const sentence of sentences) {
    listening().conclude(sentence);
    await wait(1500);
  }
}

export async function stopAndSave(server: () => VoiceServer): Promise<void> {
  await press(() => {
    voice().actions.stop();
  });
  await vi.waitFor(() => {
    expect(server().sessions.get("session-1")?.endedAt).toStrictEqual(
      expect.any(Number)
    );
  });
  await wait(100);
}

export function setUpVoicePage() {
  let server: VoiceServer | null = null;
  beforeEach(() => {
    vi.useFakeTimers();
    fakeVoiceBrowser();
    server = serveVoiceRoute();
  });
  afterEach(() => {
    cleanup();
    shown = null;
    sessionStorage.clear();
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  return {
    server: () => {
      if (!server) {
        throw new Error("The voice route only runs inside a test");
      }
      return server;
    },
  };
}
