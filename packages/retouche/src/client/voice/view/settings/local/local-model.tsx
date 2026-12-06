import { useId, useState } from "react";

import type { ListedTranscriber } from "../../../../../protocol";
import { TrashIcon } from "../../../../shell/icons";
import type { ModelDownload, Voice } from "../../../voice";
import { type OptionRow, OptionRows } from "../choice";

type ListedLocal = Extract<ListedTranscriber, { source: "local" }>;

export const LOCAL_MODELS_NAME = "Local models";
const CONFIRM_DELETE_NAME = "Confirm delete";

function sizeOf(bytes: number): string {
  return bytes < 1e9
    ? `${Math.round(bytes / 1e6)} MB`
    : `${(bytes / 1e9).toFixed(1)} GB`;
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

function LocalHint({
  download,
  model,
}: {
  download: ModelDownload | undefined;
  model: ListedLocal;
}) {
  if (download?.kind === "failed") {
    return download.error;
  }
  if (download !== undefined) {
    return <DownloadProgress {...download} />;
  }
  if (model.state === "downloading") {
    return <DownloadProgress received={0} total={0} />;
  }
  return model.model;
}

function isDownloading(
  model: ListedLocal,
  download: ModelDownload | undefined
): boolean {
  return download === undefined
    ? model.state === "downloading"
    : download.kind === "downloading";
}

function DeleteModel({
  model,
  onDelete,
}: {
  model: ListedLocal;
  onDelete: () => void;
}) {
  const [isArmed, setIsArmed] = useState(false);
  return (
    <button
      aria-label={isArmed ? undefined : `Delete ${model.name}`}
      className="dt-voice-model-action"
      data-armed={isArmed}
      onBlur={() => {
        setIsArmed(false);
      }}
      onClick={() => {
        if (isArmed) {
          onDelete();
        }
        setIsArmed(!isArmed);
      }}
      title={isArmed ? undefined : `Delete ${model.name}`}
      type="button"
    >
      {isArmed ? CONFIRM_DELETE_NAME : <TrashIcon />}
    </button>
  );
}

function ModelAction({
  model,
  onReason,
  voice,
}: {
  model: ListedLocal;
  onReason: (reason: string | null) => void;
  voice: Voice;
}) {
  const { actions, downloads } = voice;
  if (isDownloading(model, downloads.get(model.id))) {
    return (
      <button
        className="dt-voice-model-action"
        onClick={() => {
          void actions.cancelModel(model.id);
        }}
        type="button"
      >
        Cancel
      </button>
    );
  }
  if (model.state === "ready") {
    return (
      <DeleteModel
        model={model}
        onDelete={() => {
          void (async () => {
            onReason(await actions.deleteModel(model.id));
          })();
        }}
      />
    );
  }
  return (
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
  );
}

function localModelsOf(voice: Voice): ListedLocal[] {
  return voice.transcribers.filter(
    (each): each is ListedLocal => each.source === "local"
  );
}

function rowOf(
  model: ListedLocal,
  voice: Voice,
  onReason: (reason: string | null) => void
): OptionRow {
  return {
    action: <ModelAction model={model} onReason={onReason} voice={voice} />,
    hint: <LocalHint download={voice.downloads.get(model.id)} model={model} />,
    isDisabled: model.state !== "ready",
    label: model.name,
    value: model.id,
  };
}

export function LocalModels({
  onPicked,
  onReason,
  voice,
}: {
  onPicked: () => void;
  onReason: (reason: string | null) => void;
  voice: Voice;
}) {
  const headingId = useId();
  const models = localModelsOf(voice);
  const [first] = models;
  if (first === undefined) {
    return null;
  }
  const { hearing, transcriber } = voice.preferences;
  return (
    <>
      <span className="dt-voice-choice-label" id={headingId}>
        {LOCAL_MODELS_NAME}
      </span>
      <OptionRows
        labelId={headingId}
        name={LOCAL_MODELS_NAME}
        onPick={(value) => {
          voice.actions.setPreferences({
            hearing: "transcriber",
            transcriber: value,
          });
          onPicked();
        }}
        options={models.map((model) => rowOf(model, voice, onReason))}
        value={hearing === "transcriber" ? transcriber : null}
      />
      <p className="dt-voice-note">
        Audio stays on this computer. Each model downloads once to{" "}
        <code>{first.folder}</code>, for every project.
      </p>
    </>
  );
}
