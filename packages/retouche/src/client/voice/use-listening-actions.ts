import { useEffect, useRef, useState } from "react";

import {
  ENDPOINTS,
  type ListedTranscriber,
  LOCAL_MODELS,
  type LocalModel,
  localModelSchema,
} from "../../protocol";
import {
  type VoiceModelLine,
  voiceModelLineSchema,
  type VoiceModelRequest,
  voiceTranscribersSchema,
} from "../../voice/transcription-wire";
import { callDevRoute, streamDevRoute } from "../route/dev-route";
import type { RefreshRoute } from "../route/use-dev-route";
import { useLatestEvent } from "../use-latest-event";
import { refusalOf, transcriberKeyActions } from "./transcriber-keys";
import type {
  ListeningActions,
  ModelDownload,
  VoicePreferences,
} from "./voice";

type Downloads = ReadonlyMap<LocalModel, ModelDownload>;

interface Listening {
  actions: ListeningActions;
  downloads: Downloads;
}

const CUT_SHORT = "The download stopped before the end: try again.";

async function followDownload(
  model: LocalModel,
  onProgress: (download: ModelDownload) => void
): Promise<VoiceModelLine> {
  let end: VoiceModelLine = { error: CUT_SHORT, kind: "failed" };
  const refusal = await refusalOf(
    streamDevRoute({
      body: { action: "download", model } satisfies VoiceModelRequest,
      endpoint: ENDPOINTS.voiceModel,
      onLine: (line) => {
        if (line.kind === "progress") {
          const { received, total } = line;
          onProgress({ kind: "downloading", received, total });
        } else {
          end = line;
        }
      },
      schema: voiceModelLineSchema,
    })
  );
  return refusal === null ? end : { error: refusal, kind: "failed" };
}

async function askModel(request: VoiceModelRequest): Promise<string | null> {
  return await refusalOf(
    callDevRoute({
      body: request,
      endpoint: ENDPOINTS.voiceModel,
      schema: voiceTranscribersSchema,
    })
  );
}

function downloadingOnServer(transcribers: readonly ListedTranscriber[]) {
  return transcribers
    .flatMap((each) =>
      each.source === "local" && each.state === "downloading" ? [each.id] : []
    )
    .join(" ");
}

function useShownDownloads() {
  const [downloads, setDownloads] = useState<Downloads>(new Map());
  const show = (model: LocalModel, download: ModelDownload | null) => {
    setDownloads((current) => {
      const next = new Map(current);
      if (download === null) {
        next.delete(model);
      } else {
        next.set(model, download);
      }
      return next;
    });
  };
  return { downloads, show };
}

function settledActions(
  show: (model: LocalModel, download: null) => void,
  refreshRoute: RefreshRoute
): Pick<ListeningActions, "cancelModel" | "deleteModel"> {
  return {
    cancelModel: async (model) => {
      await askModel({ action: "cancel", model });
    },
    deleteModel: async (model) => {
      const refusal = await askModel({ action: "delete", model });
      show(model, null);
      await refreshRoute();
      return refusal;
    },
  };
}

export function useListeningActions(options: {
  choose: (next: Partial<VoicePreferences>) => void;
  refreshRoute: RefreshRoute;
  transcribers: readonly ListedTranscriber[];
}): Listening {
  const { choose, refreshRoute, transcribers } = options;
  const { downloads, show } = useShownDownloads();
  const followed = useRef(new Set<LocalModel>());
  const download = async (model: LocalModel) => {
    followed.current.add(model);
    show(model, { kind: "downloading", received: 0, total: 0 });
    const end = await followDownload(model, (progress) => {
      show(model, progress);
    });
    followed.current.delete(model);
    await refreshRoute();
    show(model, end.kind === "failed" ? end : null);
    if (end.kind === "done") {
      choose({ hearing: "transcriber", transcriber: model });
    }
  };
  const rejoin = useLatestEvent((listed: string) => {
    const away = listed.split(" ");
    for (const model of LOCAL_MODELS) {
      if (away.includes(model) && !followed.current.has(model)) {
        void download(model);
      }
    }
  });
  const onServer = downloadingOnServer(transcribers);
  useEffect(() => {
    rejoin(onServer);
  }, [onServer, rejoin]);
  return {
    actions: {
      ...transcriberKeyActions({ choose, refreshRoute }),
      ...settledActions(show, refreshRoute),
      downloadModel: (model) => {
        void download(model);
      },
    },
    downloads,
  };
}

// Loading a model takes seconds, so the engine starts while Session is shown
// rather than when the first word is already waiting.
export function useWarmModel(
  isShown: boolean,
  preferences: Pick<VoicePreferences, "hearing" | "transcriber">
): void {
  const local = localModelSchema.safeParse(preferences.transcriber);
  const model =
    isShown && preferences.hearing === "transcriber" && local.success
      ? local.data
      : null;
  useEffect(() => {
    if (model !== null) {
      void askModel({ action: "warm", model });
    }
  }, [model]);
}
