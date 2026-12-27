import type { Voice } from "../../voice";
import { HistorySpot, type SessionShelf } from "./session-history";
import { useSessionHistory } from "./use-session-history";

const FAILED_NOTICE =
  "Retouche couldn’t open that session. Is the dev server running?";

/** The dev route deletes the files; the recorder still holds the session they were read from. */
function closingWhatGoes(shelf: SessionShelf, voice: Voice): SessionShelf {
  return {
    ...shelf,
    remove: async (id) => {
      const isDeleted = await shelf.remove(id);
      if (isDeleted && id === voice.session?.id) {
        voice.actions.newSession();
      }
      return isDeleted;
    },
  };
}

export function DevHistory({
  onOpened,
  voice,
}: {
  onOpened: () => void;
  voice: Voice;
}) {
  const shelf = closingWhatGoes(useSessionHistory(), voice);
  return (
    <HistorySpot
      failedNotice={FAILED_NOTICE}
      onOpened={onOpened}
      shelf={shelf}
      voice={voice}
    />
  );
}
