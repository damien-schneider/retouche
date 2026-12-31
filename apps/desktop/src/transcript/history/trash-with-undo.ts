import { commands } from "../../app/contract.gen";
import type { Store } from "../../app/store";
import {
  type Conversation,
  type Transcript,
  type Transcripts,
  withoutRecordings,
  withTranscripts,
} from "../reading/transcripts";

const UNDONE_WITHIN_MS = 6000;

export interface TrashBin {
  move: (conversation: Conversation) => void;
  undo: () => void;
}

/** Hides a conversation at once, and moves it to the Trash once the person can't take it back any more. */
export function trashWithUndo(transcripts: Store<Transcripts>): TrashBin {
  let timer = 0;

  async function moveForReal(conversation: Conversation): Promise<void> {
    clearTimeout(timer);
    const refused = await refusedByTrash(conversation);
    if (refused.length > 0) {
      transcripts.set({
        ...withTranscripts(transcripts.get(), refused),
        trash: { conversation, state: "refused" },
      });
      timer = window.setTimeout(() => {
        transcripts.set({ ...transcripts.get(), trash: null });
      }, UNDONE_WITHIN_MS);
    } else if (transcripts.get().trash?.conversation === conversation) {
      transcripts.set({ ...transcripts.get(), trash: null });
    }
  }

  return {
    move: (conversation) => {
      const { trash } = transcripts.get();
      if (trash?.state === "leaving") {
        void moveForReal(trash.conversation);
      }
      const ids = conversation.recordings.map(({ id }) => id);
      transcripts.set({
        ...withoutRecordings(transcripts.get(), ids),
        trash: { conversation, state: "leaving" },
      });
      timer = window.setTimeout(() => {
        void moveForReal(conversation);
      }, UNDONE_WITHIN_MS);
    },
    undo: () => {
      const { trash } = transcripts.get();
      if (trash?.state === "leaving") {
        clearTimeout(timer);
        const { id, recordings } = trash.conversation;
        transcripts.set({
          ...withTranscripts(transcripts.get(), recordings),
          selectedId: id,
          trash: null,
        });
      }
    },
  };
}

/** What macOS left where it was. */
async function refusedByTrash({
  recordings,
}: Conversation): Promise<Transcript[]> {
  const moves = await Promise.all(
    recordings.map(async (recording) => ({
      moved: await commands.moveToTrash(recording.id),
      recording,
    }))
  );
  return moves
    .filter(({ moved }) => moved.status === "error")
    .map(({ recording }) => recording);
}
