import { useEffect, useState, useSyncExternalStore } from "react";
import { z } from "zod";

import {
  type StoredPreference,
  useStoredPreference,
} from "../../shell/stored-preference";
import { useMicBlocker } from "../../voice/record/use-mic-blocker";
import { unlessBlocked } from "../../voice/session/session-actions";
import type { VoiceSettings } from "../../voice/session/voice-host";
import type { VoiceState } from "../../voice/session/voice-store";
import { useListening } from "../../voice/use-listening";
import {
  type CaptureProblem,
  type Hearing,
  needsLanguage,
  PHASE_TRAITS,
} from "../../voice/voice";
import type { Live, LiveActions, LiveOptions } from "../live";
import {
  LiveStudio,
  type SavedRecording,
  type StudioState,
} from "./live-studio";

interface LivePreferences {
  language: string;
}

const DEFAULT_LANGUAGE = "en-US";

const LIVE_PREFERENCES: StoredPreference<LivePreferences> = {
  fallback: {
    language:
      typeof navigator === "undefined" || navigator.language === ""
        ? DEFAULT_LANGUAGE
        : navigator.language,
  },
  key: "retouche-live-preferences",
  kind: "local",
  schema: z.object({ language: z.string().min(1) }),
};

// Production knows no agent and no component name.
function recorderSettings(hearing: Hearing, language: string): VoiceSettings {
  return {
    agents: [],
    components: [],
    preferences: {
      agent: null,
      agentSettings: {},
      hearing,
      images: 0,
      isLive: false,
      language,
      microphone: null,
      transcriber: null,
    },
  };
}

// One studio for as long as the component lives.
function useStudioState(settings: VoiceSettings) {
  return useState(() => new LiveStudio(settings));
}

function useStudio(settings: VoiceSettings, sendTo: string | null): LiveStudio {
  const [studio] = useStudioState(settings);
  const { hearing, language } = settings.preferences;

  useEffect(() => {
    studio.attach();
    return () => {
      studio.detach();
    };
  }, [studio]);

  useEffect(
    () => (sendTo === null ? undefined : studio.sendTo(sendTo)),
    [sendTo, studio]
  );

  useEffect(() => {
    studio.controller.configure(recorderSettings(hearing, language));
  }, [hearing, language, studio]);

  return studio;
}

function studioActions(
  studio: LiveStudio,
  blocker: CaptureProblem | null,
  setPreferences: (next: LivePreferences) => void
): LiveActions {
  const { controller } = studio;
  const { loadShot, pause, stop } = controller.actions;
  return {
    ...unlessBlocked(controller.actions, blocker),
    connect: studio.connect,
    disconnect: studio.disconnect,
    download: studio.download,
    loadShot,
    pause,
    readCode: studio.readCode,
    remove: studio.remove,
    retry: studio.retry,
    setLanguage: (language) => {
      controller.setPreferences({ language });
      setPreferences({ language });
    },
    stop,
    write: studio.write,
  };
}

function recordingFields(
  { capture, isSettling, session, sync }: VoiceState,
  { saved, ...receivers }: StudioState,
  blocker: CaptureProblem | null
): Omit<Live, "actions" | "feed" | "language"> {
  const { phase } = capture;
  const underway = PHASE_TRAITS[phase].isUnderway ? session : null;
  const marked = (each: SavedRecording) => ({
    ...each,
    isRecording: each.id === underway?.id,
  });
  const syncProblem = sync === "saved" ? null : "save-failed";
  return {
    ...receivers,
    isBlocked: blocker !== null,
    isSettling,
    phase,
    problem: syncProblem ?? blocker ?? capture.problem,
    session,
    sessions:
      saved === null || saved === "unreadable" ? saved : saved.map(marked),
  };
}

export function useLive({ sendTo, transcribers }: LiveOptions): Live {
  const [{ language }, setPreferences] = useStoredPreference(LIVE_PREFERENCES);
  const { blocker: listeningBlocker, listening } = useListening({
    isShown: true,
    stored: { hearing: "browser", language, transcriber: null },
    transcribers,
  });
  const micBlocker = useMicBlocker(true);
  const blocker = listeningBlocker ?? micBlocker;
  const hearing = listening?.hearing ?? "browser";
  const studio = useStudio(recorderSettings(hearing, language), sendTo);
  const { controller } = studio;
  const state = useSyncExternalStore(controller.subscribe, controller.read);
  const studioState = useSyncExternalStore(studio.subscribe, studio.read);
  return {
    ...recordingFields(state, studioState, blocker),
    actions: studioActions(studio, blocker, setPreferences),
    feed: controller.recorder.feed,
    language: needsLanguage(hearing) ? language : null,
  };
}
