import type { MouseEvent } from "react";

import {
  commands,
  type RecorderState,
  type RetoucheView,
} from "../app/contract.gen";
import { IconButton } from "../ui/buttons";
import { duration } from "../ui/duration";
import { CloseIcon } from "../ui/icons";
import { Busy } from "./busy";
import { MenuButton } from "./controls";
import { CopyPromptButton } from "./copy-prompt-button";
import { Preparing } from "./preparing";

/** Who writes the words, then what to do with the recording. */
export function BeforeOrb({ view }: { view: RetoucheView }) {
  const { recorder } = view;
  switch (recorder.kind) {
    case "idle": {
      return (
        <MenuButton
          label="What writes your words"
          showMenu={commands.showTranscriberMenu}
          value={view.picked?.transcriber ?? "Transcriber"}
        />
      );
    }
    case "preparing": {
      return (
        <Preparing
          download={recorder.download ?? null}
          hearing={view.hearing ?? null}
        />
      );
    }
    case "recording": {
      return <CopyPromptButton />;
    }
    case "stopping": {
      return <Busy>{view.isQuitting ? "Quitting…" : "Finishing…"}</Busy>;
    }
  }
}

/** How they are written, then how far the recording is. */
export function AfterOrb({ view }: { view: RetoucheView }) {
  const { picked, recorder } = view;
  if (recorder.kind === "recording") {
    return (
      <span className="font-medium tabular-nums">
        {duration(recorder.seconds)}
      </span>
    );
  }
  if (recorder.kind !== "idle" || !picked) {
    return null;
  }
  return picked.hasOtherWays ? (
    <MenuButton
      label={
        view.hearing?.kind === "system"
          ? "The language you speak"
          : "Where Mistral runs"
      }
      showMenu={commands.showWaysMenu}
      value={picked.way}
    />
  ) : (
    <span className="text-soft truncate">{picked.way}</span>
  );
}

/** At the end of the bar. A recording is only left by the orb. */
export function LeaveButton({ state }: { state: RecorderState["kind"] }) {
  switch (state) {
    case "idle": {
      return (
        <IconButton label="Quit Retouche" onClick={quit}>
          <CloseIcon />
        </IconButton>
      );
    }
    case "preparing": {
      return (
        <IconButton
          label="Cancel"
          onClick={() => {
            void commands.stop();
          }}
        >
          <CloseIcon />
        </IconButton>
      );
    }
    case "recording":
    case "stopping": {
      // Keeps what is beside it as far from the orb.
      return <span className="w-8" />;
    }
  }
}

/** It comes where Cancel was: the second click of a double one must not quit. */
function quit({ detail: clicks }: MouseEvent): void {
  if (clicks < 2) {
    void commands.quit();
  }
}
