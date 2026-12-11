import type { ReactNode } from "react";

import type { ListedTranscriber } from "../../../../../protocol";
import { TrashIcon } from "../../../../shell/icons";
import type { ModelDownload, Voice } from "../../../voice";
import { ArmedButton, type SelectOption } from "../choice";

type ListedLocal = Extract<ListedTranscriber, { source: "local" }>;

export const CONFIRM_DELETE_NAME = "Confirm delete";
export const CANCEL_DOWNLOAD_NAME = "Cancel";

// A no-break space keeps the number on the same line as its unit.
function sizeOf(bytes: number): string {
  return bytes < 1e9
    ? `${Math.round(bytes / 1e6)}\u00A0MB`
    : `${(bytes / 1e9).toFixed(1)}\u00A0GB`;
}

function DownloadProgress({
  received,
  total,
}: {
  received: number;
  total: number;
}) {
  if (total === 0) {
    return <>Starting the download…</>;
  }
  const percent = Math.round((received / total) * 100);
  return (
    <>
      Downloading · {sizeOf(received)} of {sizeOf(total)}
      <span
        aria-label="Downloaded"
        aria-valuemax={100}
        aria-valuemin={0}
        aria-valuenow={percent}
        className="dt-voice-progress"
        role="progressbar"
      >
        <span style={{ width: `${percent}%` }} />
      </span>
    </>
  );
}

function downloadHint(download: ModelDownload | undefined): ReactNode {
  if (download === undefined) {
    return <DownloadProgress received={0} total={0} />;
  }
  return download.kind === "failed" ? (
    download.error
  ) : (
    <DownloadProgress {...download} />
  );
}

function isDownloading(
  model: ListedLocal,
  download: ModelDownload | undefined
): boolean {
  return download === undefined
    ? model.state === "downloading"
    : download.kind === "downloading";
}

function localModelsOf(voice: Voice): ListedLocal[] {
  return voice.transcribers.filter(
    (each): each is ListedLocal => each.source === "local"
  );
}

// A model not downloaded yet, which picking downloads before it listens.
export function missingModel(
  voice: Voice,
  id: string
): ListedLocal | undefined {
  return localModelsOf(voice).find(
    (model) => model.id === id && model.state !== "ready"
  );
}

function localHint(model: ListedLocal, isBusy: boolean): string {
  if (model.state === "ready") {
    return model.model;
  }
  const step = isBusy ? "Downloading" : `${sizeOf(model.download)} download`;
  return `${model.model} · ${step}`;
}

export function localOption(
  model: ListedLocal,
  voice: Voice,
  onReason: (reason: string | null) => void
): SelectOption {
  const isBusy = isDownloading(model, voice.downloads.get(model.id));
  const option = {
    hint: localHint(model, isBusy),
    isDisabled: isBusy,
    label: model.name,
    value: model.id,
  };
  return model.state === "ready"
    ? {
        ...option,
        action: <DeleteModel model={model} onReason={onReason} voice={voice} />,
      }
    : option;
}

export function localModelsAbout(voice: Voice) {
  const [first] = localModelsOf(voice);
  return first === undefined ? null : (
    <>
      Local models keep the audio on this computer. Each downloads once to{" "}
      <code>{first.folder}</code>, for every project.
    </>
  );
}

function DownloadLine({ model, voice }: { model: ListedLocal; voice: Voice }) {
  const { actions, downloads } = voice;
  const download = downloads.get(model.id);
  const isBusy = isDownloading(model, download);
  return (
    <div aria-label={model.name} className="dt-voice-download" role="group">
      <span className="dt-voice-download-text">
        <span>{model.name}</span>
        <span className="dt-voice-hint">{downloadHint(download)}</span>
      </span>
      {isBusy ? (
        <button
          className="dt-voice-model-action"
          onClick={() => {
            void actions.cancelModel(model.id);
          }}
          type="button"
        >
          {CANCEL_DOWNLOAD_NAME}
        </button>
      ) : (
        <button
          className="dt-voice-model-action"
          data-download
          onClick={() => {
            actions.downloadModel(model.id);
          }}
          type="button"
        >
          Download {sizeOf(model.download)}
        </button>
      )}
    </div>
  );
}

// Every download underway or failed, whichever way to listen is chosen: the chosen one only changes once a model is ready.
export function ModelDownloads({ voice }: { voice: Voice }) {
  const { downloads } = voice;
  return localModelsOf(voice)
    .filter((model) => downloads.has(model.id) || model.state === "downloading")
    .map((model) => (
      <DownloadLine key={model.id} model={model} voice={voice} />
    ));
}

function DeleteModel({
  model,
  onReason,
  voice,
}: {
  model: ListedLocal;
  onReason: (reason: string | null) => void;
  voice: Voice;
}) {
  return (
    <ArmedButton
      className="dt-voice-model-action dt-voice-model-delete"
      confirmName={CONFIRM_DELETE_NAME}
      label={`Delete ${model.name}`}
      onConfirm={() => {
        void (async () => {
          onReason(await voice.actions.deleteModel(model.id));
        })();
      }}
    >
      <TrashIcon />
    </ArmedButton>
  );
}
