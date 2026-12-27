import {
  type HistoryState,
  HistorySpot,
  type SessionShelf,
} from "../../../voice/view/history/session-history";
import type { Live } from "../../live";
import { DownloadButton } from "./download-button";

const FAILED_NOTICE = "This browser didn’t let Retouche open that session.";

function stateOf(sessions: Live["sessions"]): HistoryState {
  if (sessions === null) {
    return { kind: "loading" };
  }
  return sessions === "unreadable"
    ? { kind: "failed" }
    : { kind: "ready", sessions };
}

function browserShelf({ actions, sessions }: Live): SessionShelf {
  return {
    reload: actions.retry,
    remove: async (id) => {
      try {
        await actions.remove(id);
        return true;
      } catch {
        return false;
      }
    },
    state: stateOf(sessions),
  };
}

export function LiveHistory({
  live,
  onOpened,
}: {
  live: Live;
  onOpened: () => void;
}) {
  return (
    <HistorySpot
      failedNotice={FAILED_NOTICE}
      onOpened={onOpened}
      renderTool={({ id }) => (
        <DownloadButton
          look="icon"
          onDownload={async () => {
            await live.actions.download(id);
          }}
        />
      )}
      shelf={browserShelf(live)}
      voice={live}
    />
  );
}
