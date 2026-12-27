import type { Live, LiveActions } from "../src/client/live/live";
import { UNNAMED } from "../src/client/picker/element/element-naming";
import type { VoiceFeed, VoiceLive } from "../src/client/voice/voice";
import type { LiveCodePlace } from "../src/live/live-protocol";
import type {
  VoiceMoment,
  VoicePassage,
  VoiceSession,
  VoiceSessionSummary,
} from "../src/protocol";

const SHOT = { height: 800, width: 1280 };
const BUTTON = { height: 44, width: 190, x: 300, y: 340 };
const TITLE = { height: 52, width: 380, x: 300, y: 160 };
const MINUTE = 60_000;

/** A page drawn on a canvas, standing in for a screenshot. */
async function drawnPage(): Promise<string | null> {
  const canvas = new OffscreenCanvas(SHOT.width, SHOT.height);
  const context = canvas.getContext("2d");
  if (context === null) {
    return null;
  }
  context.fillStyle = "#fbfaf8";
  context.fillRect(0, 0, SHOT.width, SHOT.height);
  context.fillStyle = "#2563eb";
  context.fillRect(BUTTON.x, BUTTON.y, BUTTON.width, BUTTON.height);
  context.fillStyle = "#ffffff";
  context.font = "16px system-ui";
  context.fillText("Start a subscription", BUTTON.x + 20, BUTTON.y + 28);
  context.fillStyle = "#1d1d1f";
  context.font = "bold 40px system-ui";
  context.fillText("Northwind Coffee", TITLE.x, TITLE.y + 40);
  return URL.createObjectURL(await canvas.convertToBlob());
}

function moment(
  id: string,
  pointed: { rect: typeof BUTTON; tag: string; text: string }
): VoiceMoment {
  return {
    atMs: 1500,
    durationMs: 600,
    element: {
      ariaLabel: null,
      callSite: null,
      component: null,
      componentSite: null,
      placeholder: null,
      role: null,
      tag: pointed.tag,
      textContent: pointed.text,
    },
    id,
    kind: "point",
    page: "/",
    rect: pointed.rect,
    shotId: "shot",
  };
}

function passage(id: string, momentIds: string[], text: string): VoicePassage {
  return { endMs: 6000, id, momentIds, page: "/", startMs: 1000, text };
}

function recording(passages: VoicePassage[]): VoiceSession {
  return {
    analysis: { agent: null, at: null, error: null, passageCount: 0, runs: [] },
    dismissed: [],
    endedAt: null,
    feedback: [],
    folder: "",
    id: "open",
    language: "en-US",
    moments: [
      moment("button", {
        rect: BUTTON,
        tag: "button",
        text: "Start a subscription",
      }),
      moment("title", { rect: TITLE, tag: "h1", text: "Northwind Coffee" }),
    ],
    origin: window.location.origin,
    passages,
    revision: 1,
    shots: [{ ...SHOT, atMs: 1400, id: "shot", page: "/", path: "" }],
    startedAt: Date.now() - 2 * MINUTE,
    undoAsked: [],
  };
}

const RECORDED = recording([
  passage(
    "one",
    ["button"],
    "This button should be bigger, and it should say what it costs per month."
  ),
  passage("two", ["title"], "And the title is too heavy next to it."),
]);

function summary(
  id: string,
  label: string,
  minutesAgo: number
): VoiceSessionSummary {
  return {
    id,
    itemCount: 2,
    label,
    page: "/",
    recordedMs: 42_000,
    startedAt: Date.now() - minutesAgo * MINUTE,
  };
}

const SAVED = [
  summary("open", RECORDED.passages[0]?.text ?? "", 2),
  summary(
    "yesterday",
    "The logo sits too close to the menu on small screens",
    1500
  ),
  { ...summary("older", "", 4300), page: "/checkout" },
];

const IDLE: Omit<Live, "actions" | "feed"> = {
  isBlocked: false,
  isSettling: false,
  language: "en-US",
  listener: { kind: "off", problem: null },
  naming: UNNAMED,
  phase: "idle",
  problem: null,
  recordStarts: 0,
  session: null,
  sessions: [],
  shotUrls: new Map(),
  upload: null,
};

const AFTER = { session: RECORDED, sessions: SAVED };

export interface LiveState extends Partial<Omit<Live, "actions" | "feed">> {
  heard?: string;
  isSentToSite?: boolean;
}

const LIVE_STATES = {
  connected: { ...AFTER, listener: { hasAgent: false, kind: "connected" } },
  connecting: { ...AFTER, listener: { kind: "connecting" } },
  "first-use": {},
  following: { ...AFTER, listener: { hasAgent: true, kind: "connected" } },
  gone: { ...AFTER, listener: { kind: "off", problem: "gone" } },
  hearing: {
    heard: "this button should be bigger and it should say what it costs",
    phase: "recording",
  },
  interrupted: { ...AFTER, phase: "paused", problem: "interrupted" },
  "mic-denied": { problem: "mic-denied" },
  "nothing-heard": { session: { ...recording([]), id: "" } },
  paused: { ...AFTER, phase: "paused" },
  reading: { sessions: null },
  recorded: AFTER,
  recording: { phase: "recording" },
  "save-failed": { ...AFTER, problem: "save-failed" },
  saved: { sessions: SAVED },
  "sent-to-site": { ...AFTER, isSentToSite: true, upload: "sent" },
  settling: { ...AFTER, isSettling: true },
  starting: { phase: "starting" },
  unreachable: { ...AFTER, listener: { kind: "off", problem: "unreachable" } },
  unsupported: { isBlocked: true, problem: "unsupported" },
  "upload-failed": { ...AFTER, isSentToSite: true, upload: "failed" },
  uploading: { ...AFTER, isSentToSite: true, upload: "sending" },
  "wrong-code": { ...AFTER, listener: { kind: "off", problem: "wrong-code" } },
} satisfies Record<string, LiveState>;

export const STATES_BY_NAME = new Map<string, LiveState>(
  Object.entries(LIVE_STATES)
);

function stillFeed(heard: string | undefined, phase: Live["phase"]): VoiceFeed {
  const isHearing = phase === "recording";
  const values: VoiceLive = {
    elapsedMs: 23_000,
    interim: heard ?? "",
    isInstalling: false,
    isSpeaking: heard !== undefined,
    level: isHearing ? 0.6 : 0,
    pointed: isHearing ? document.querySelector("#buy") : null,
  };
  return { read: () => values, subscribe: () => () => {} };
}

async function never(): Promise<void> {
  await Promise.withResolvers<undefined>().promise;
}

export type LiveValues = Omit<Live, "actions">;

type LiveUpdate = (change: (live: LiveValues) => LiveValues) => void;

function recorderActions(update: LiveUpdate) {
  const move = (phase: Live["phase"], state: LiveState = {}) => {
    update((live) => ({
      ...live,
      ...state,
      feed: stillFeed(state.heard, phase),
      phase,
    }));
  };
  return {
    newSession: () => {
      move("idle", { session: null });
    },
    openSession: async (id: string) => {
      await Promise.resolve();
      move("idle", { session: { ...RECORDED, id } });
      return "found" as const;
    },
    pause: () => {
      move("paused");
    },
    resume: () => {
      move("recording");
    },
    start: () => {
      move("recording");
    },
    stop: () => {
      move("idle", AFTER);
    },
  };
}

function handoverActions(update: LiveUpdate) {
  const listen = (listener: Live["listener"]) => {
    update((live) => ({ ...live, listener }));
  };
  return {
    connect: async (code: string) => {
      listen({ kind: "connecting" });
      await Promise.resolve();
      listen(
        code === "1234"
          ? { hasAgent: false, kind: "connected" }
          : { kind: "off", problem: "wrong-code" }
      );
    },
    disconnect: () => {
      listen({ kind: "off", problem: null });
    },
    download: never,
    retry: () => {
      update((live) => ({ ...live, upload: "sending" }));
    },
  };
}

const DEMO_PLACES: LiveCodePlace[] = [
  {
    code: `<button
  className={cn(buttonVariants({ size, variant }), className)}
  type="button"
  {...props}
>
  {children}
</button>`,
    component: "Button",
    isCut: false,
    line: 42,
    path: "packages/ui/src/components/button.tsx",
  },
  {
    code: `<section className="flex flex-col gap-6">
  <h2 className="text-2xl font-semibold">Pricing</h2>
  <Button size="lg">Upgrade</Button>
</section>`,
    component: "PricingPage",
    isCut: false,
    line: 118,
    path: "apps/web/src/app/pricing/page.tsx",
  },
];

export function fakeActions(update: LiveUpdate): LiveActions {
  return {
    ...handoverActions(update),
    ...recorderActions(update),
    loadShot: async (shotId) => {
      const url = await drawnPage();
      if (url !== null) {
        update((live) => ({
          ...live,
          shotUrls: new Map([...live.shotUrls, [shotId, url]]),
        }));
      }
      return url;
    },
    readCode: async () => await Promise.resolve({ places: DEMO_PLACES }),
    remove: async (id) => {
      await Promise.resolve();
      update((live) => ({
        ...live,
        session: live.session?.id === id ? null : live.session,
        sessions:
          live.sessions === null || live.sessions === "unreadable"
            ? live.sessions
            : live.sessions.filter((each) => each.id !== id),
      }));
    },
    setLanguage: (language) => {
      update((live) => ({ ...live, language }));
    },
    write: () => crypto.randomUUID(),
  };
}

export function liveValues(state: LiveState): LiveValues {
  return {
    ...IDLE,
    ...state,
    feed: stillFeed(state.heard, state.phase ?? "idle"),
  };
}
