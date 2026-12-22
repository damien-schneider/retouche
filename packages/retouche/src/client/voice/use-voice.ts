import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { z } from "zod";

import {
  agentChoicesSchema,
  type CatalogAgent,
  VOICE_MAX_IMAGES,
  type VoiceAgent,
} from "../../protocol";
import type { DevRouteState, RefreshRoute } from "../route/use-dev-route";
import {
  type StoredPreference,
  useStoredPreference,
} from "../shell/stored-preference";
import { useLatestEvent } from "../use-latest-event";
import { useEdits } from "./edits/use-edits";
import { useFollow } from "./follow/use-follow";
import { useMicBlocker } from "./record/use-mic-blocker";
import {
  isLeftLongAgo,
  markSessionSeen,
  readStoredSession,
  storeSession,
} from "./session/sync/voice-storage";
import {
  type ControllerActions,
  VoiceController,
  type VoiceSettings,
} from "./session/voice-controller";
import type { SyncState, VoiceState } from "./session/voice-store";
import { useListening } from "./use-listening";
import { useListeningActions, useWarmModel } from "./use-listening-actions";
import {
  HEARINGS,
  type Voice,
  type VoiceActions,
  type VoicePreferences,
  type VoiceProblem,
} from "./voice";

const DEFAULT_LANGUAGE = "en-US";
const NO_AGENTS: VoiceAgent[] = [];
const NO_CATALOG: CatalogAgent[] = [];

const VOICE_PREFERENCES: StoredPreference<VoicePreferences> = {
  fallback: {
    agent: null,
    agentSettings: {},
    hearing: "browser",
    images: VOICE_MAX_IMAGES,
    isLive: true,
    language:
      typeof navigator === "undefined" || navigator.language === ""
        ? DEFAULT_LANGUAGE
        : navigator.language,
    microphone: null,
    transcriber: null,
  },
  key: "retouche-voice-preferences",
  kind: "local",
  schema: z.object({
    agent: z.string().nullable(),
    agentSettings: z.record(z.string(), agentChoicesSchema).default({}),
    hearing: z.enum(HEARINGS).default("browser"),
    images: z
      .number()
      .int()
      .min(0)
      .max(VOICE_MAX_IMAGES)
      .default(VOICE_MAX_IMAGES),
    isLive: z.boolean(),
    language: z.string().min(1),
    microphone: z.string().min(1).nullable().default(null),
    transcriber: z.string().nullable().default(null),
  }),
};

const ROUTE_PROBLEMS: Partial<Record<DevRouteState["kind"], VoiceProblem>> = {
  missing: "route-missing",
  outdated: "route-outdated",
  refused: "route-refused",
  unpaired: "route-unpaired",
};

const SYNC_PROBLEMS: Record<SyncState, VoiceProblem | null> = {
  saved: null,
  unloaded: "save-failed",
  unsaved: "save-failed",
};

// What fails a start for sure: the route before the listening, the listening before the microphone.
function blockerOf(
  route: DevRouteState,
  listening: VoiceProblem | null,
  mic: VoiceProblem | null
): VoiceProblem | null {
  return ROUTE_PROBLEMS[route.kind] ?? listening ?? mic;
}

function useVoicePreferences(route: DevRouteState, isShown: boolean) {
  const [stored, setStored] = useStoredPreference(VOICE_PREFERENCES);
  const status = route.kind === "ready" ? route.status : null;
  const agents = status?.agents ?? null;
  const { blocker, listening, offer } = useListening({
    isShown,
    status,
    stored,
  });
  const agent =
    agents?.find(({ id }) => id === stored.agent) ??
    agents?.find(({ state }) => state !== "signed-out") ??
    agents?.[0] ??
    null;
  return {
    agents,
    listeningBlocker: blocker,
    offer,
    preferences: { ...stored, ...listening, agent: agent?.id ?? null },
    setStored,
  };
}

function useControllerConfigured(
  controller: VoiceController,
  settings: VoiceSettings
): void {
  const { agents, components } = settings;
  const {
    agent,
    agentSettings,
    hearing,
    images,
    isLive,
    language,
    microphone,
    transcriber,
  } = settings.preferences;

  useEffect(() => {
    controller.configure({
      agents,
      components,
      preferences: {
        agent,
        agentSettings,
        hearing,
        images,
        isLive,
        language,
        microphone,
        transcriber,
      },
    });
  }, [
    agent,
    agentSettings,
    agents,
    components,
    controller,
    hearing,
    images,
    isLive,
    language,
    microphone,
    transcriber,
  ]);
}

function useControllerLifecycle(
  controller: VoiceController,
  settings: VoiceSettings,
  route: DevRouteState
): void {
  useControllerConfigured(controller, settings);

  const readyStatus = route.kind === "ready" ? route.status : null;
  useEffect(() => {
    if (readyStatus) {
      void controller.restore();
    }
  }, [controller, readyStatus]);

  useEffect(() => {
    controller.attach();
    return () => {
      controller.dispose();
    };
  }, [controller]);
}

const SEEN_BEAT_MS = 30_000;

function sessionFields({
  analysis,
  isSettling,
  recordStarts,
  session,
  shotUrls,
}: VoiceState) {
  return { analysis, isSettling, recordStarts, session, shotUrls };
}

function isLeftBehind(state: VoiceState): boolean {
  const stored = readStoredSession();
  return (
    state.capture.phase === "idle" &&
    state.analysis.kind !== "running" &&
    stored !== null &&
    stored.id === state.session?.id &&
    isLeftLongAgo(stored)
  );
}

function useNewSessionOnReturn(
  controller: VoiceController,
  isShown: boolean,
  startOver: () => void
): void {
  const onReturn = useLatestEvent(() => {
    if (isLeftBehind(controller.read())) {
      startOver();
    }
  });
  const markSeen = useLatestEvent(() => {
    const id = controller.read().session?.id;
    if (id !== undefined) {
      markSessionSeen(id);
    }
  });
  useEffect(() => {
    if (!isShown) {
      return;
    }
    onReturn();
    markSeen();
    const timer = window.setInterval(markSeen, SEEN_BEAT_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [isShown, markSeen, onReturn]);
}

function useVoiceController(settings: VoiceSettings) {
  const [controller, setController] = useState(
    () => new VoiceController(settings)
  );
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.read,
    controller.read
  );
  // Two sessions opened in a row can load out of order: only the last one asked for may show.
  const latestChoice = useRef(0);
  const sessionActions = {
    newSession: () => {
      latestChoice.current++;
      void controller.leave();
      setController(new VoiceController(settings));
    },
    openSession: async (id: string) => {
      const choice = ++latestChoice.current;
      const opened = {
        beatAt: Date.now(),
        elapsedMs: 0,
        id,
        isHandedOver: false,
        isRecording: false,
        unsent: null,
      };
      const next = new VoiceController(settings);
      const outcome = await next.show(opened);
      if (outcome !== "found" || choice !== latestChoice.current) {
        next.dispose();
        return outcome;
      }
      void controller.leave();
      storeSession(opened);
      setController(next);
      return outcome;
    },
  } satisfies Pick<Voice["actions"], "newSession" | "openSession">;
  return { controller, sessionActions, state };
}

function unlessBlocked(
  actions: ControllerActions,
  blocker: VoiceProblem | null
): Pick<VoiceActions, "resume" | "start"> {
  const guarded = (action: () => void) => () => {
    if (blocker === null) {
      action();
    }
  };
  return { resume: guarded(actions.resume), start: guarded(actions.start) };
}

function useRouteFollow(
  route: DevRouteState,
  isShown: boolean,
  session: VoiceState["session"]
) {
  const follow = route.kind === "ready" ? route.status.follow : null;
  const isOffered = isShown && follow !== null;
  const { followed, setFast } = useFollow({
    isOffered,
    session: session?.id ?? "",
  });
  const fields: Pick<Voice, "edits" | "follow" | "followed"> = {
    edits: useEdits(isOffered, session?.id ?? null),
    follow,
    followed,
  };
  return { fields, setFast };
}

function routeFields(
  route: DevRouteState
): Pick<Voice, "catalog" | "isChecking" | "routeError"> {
  return {
    catalog: route.kind === "ready" ? route.status.catalog : NO_CATALOG,
    isChecking: route.kind === "checking",
    routeError: route.kind === "refused" ? route.message : null,
  };
}

function problemFields(
  blocker: VoiceProblem | null,
  state: VoiceState
): Pick<Voice, "isBlocked" | "problem"> {
  const { capture, sync } = state;
  return {
    isBlocked: blocker !== null,
    problem: blocker ?? capture.problem ?? SYNC_PROBLEMS[sync],
  };
}

export function useVoice(options: {
  components: readonly string[];
  isOffered: boolean;
  isShown: boolean;
  refreshRoute: RefreshRoute;
  route: DevRouteState;
}): Voice {
  const { components, isOffered, isShown, refreshRoute, route } = options;
  const { agents, listeningBlocker, offer, preferences, setStored } =
    useVoicePreferences(route, isShown);
  const settings = { agents: agents ?? NO_AGENTS, components, preferences };
  const { controller, sessionActions, state } = useVoiceController(settings);
  useNewSessionOnReturn(controller, isShown, sessionActions.newSession);
  const blocker = blockerOf(route, listeningBlocker, useMicBlocker(isShown));
  useControllerLifecycle(controller, settings, route);
  const setPreferences = (next: Partial<VoicePreferences>) => {
    controller.setPreferences(next);
    setStored((current) => ({ ...current, ...next }));
  };
  const listening = useListeningActions({
    choose: setPreferences,
    refreshRoute,
    transcribers: offer.transcribers,
  });
  useWarmModel(isShown, preferences);
  const routeFollow = useRouteFollow(route, isShown, state.session);
  return {
    ...offer,
    actions: {
      ...controller.actions,
      ...listening.actions,
      ...sessionActions,
      ...unlessBlocked(controller.actions, blocker),
      setFollowFast: routeFollow.setFast,
      setPreferences,
    },
    isOffered,
    agents,
    ...sessionFields(state),
    ...routeFields(route),
    downloads: listening.downloads,
    feed: controller.recorder.feed,
    ...routeFollow.fields,
    phase: state.capture.phase,
    preferences,
    ...problemFields(blocker, state),
    run: controller.run,
  };
}
