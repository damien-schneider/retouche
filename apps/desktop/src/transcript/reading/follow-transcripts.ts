import { readAsAgent } from "../../../../../packages/retouche/src/server/screen/seen/agent-view";
import {
  commands,
  events as heard,
  type ListedRecording,
  type RetoucheView,
} from "../../app/contract.gen";
import { type Store, storeOf } from "../../app/store";
import { oneAtATime } from "./one-at-a-time";
import {
  type Content,
  isLive,
  NO_TRANSCRIPTS,
  type Transcripts,
  withoutRecordings,
  withoutSilent,
  withTranscript,
} from "./transcripts";

/** Reads what is there, then what is added, for as long as the transcript is open. */
export function followTranscripts(
  retouche: Store<RetoucheView>
): Store<Transcripts> {
  const transcripts = storeOf({
    ...NO_TRANSCRIPTS,
    openedAt: Date.now(),
  });
  let wasOpen = false;
  const followLive = liveReader(transcripts);

  function follow(): void {
    const view = retouche.get();
    if (view.transcript.isOpen) {
      if (!wasOpen) {
        void loadAll(transcripts);
      }
      followLive(view.recorder);
    }
    wasOpen = view.transcript.isOpen;
  }

  retouche.subscribe(follow);
  follow();
  tellConversation(transcripts);
  void heard.newConversation.listen(() => {
    transcripts.set({ ...transcripts.get(), selectedId: null });
  });
  return transcripts;
}

/** What is recorded next goes on from the conversation that is read. */
function tellConversation(transcripts: Store<Transcripts>): void {
  let told: string | null = null;
  transcripts.subscribe(() => {
    const { selectedId } = transcripts.get();
    if (selectedId !== told) {
      told = selectedId;
      void commands.openConversation(selectedId);
    }
  });
}

async function loadAll(transcripts: Store<Transcripts>): Promise<void> {
  const listed = await commands.listRecordings();
  if (listed.status === "error") {
    transcripts.set({ ...transcripts.get(), failure: listed.error });
    return;
  }
  forgetGone(transcripts, listed.data);
  for (const recording of listed.data) {
    if (!isKnown(transcripts.get(), recording.id)) {
      await read(transcripts, recording);
    }
  }
  transcripts.set({ ...transcripts.get(), failure: null, isLoaded: true });
}

/** Deleted elsewhere since the last time. */
function forgetGone(
  transcripts: Store<Transcripts>,
  listed: ListedRecording[]
): void {
  const left = new Set(listed.map(({ id }) => id));
  const gone = transcripts
    .get()
    .all.map(({ id }) => id)
    .filter((id) => !left.has(id));
  if (gone.length > 0) {
    transcripts.set(withoutRecordings(transcripts.get(), gone));
  }
}

/** One that is over never changes. */
function isKnown({ all, trash }: Transcripts, id: string): boolean {
  return (
    (trash?.state === "leaving" &&
      trash.conversation.recordings.some((leaving) => leaving.id === id)) ||
    all.some((transcript) => transcript.id === id && !isLive(transcript))
  );
}

async function read(
  transcripts: Store<Transcripts>,
  { id, startedAt }: ListedRecording
): Promise<void> {
  const content = await contentOf(id);
  if (content !== null) {
    transcripts.set(
      withTranscript(transcripts.get(), { content, id, startedAt })
    );
  }
}

/** Null until something is written. */
async function contentOf(id: string): Promise<Content | null> {
  const written = await commands.readRecording(id);
  if (written.status === "error") {
    return { kind: "unreadable", reason: written.error };
  }
  if (written.data === null) {
    return null;
  }
  const { events, folder, isWriterAlive, script } = written.data;
  const reading = readAsAgent(events, {
    folder,
    id,
    isAlive: () => isWriterAlive,
    now: Date.now(),
    script,
  });
  if ("error" in reading) {
    return { kind: "unreadable", reason: reading.error };
  }
  return reading.view && { kind: "seen", view: reading.view };
}

/** Reads the recording under way each time it grows, and once more when its last words are in. */
function liveReader(
  transcripts: Store<Transcripts>
): (recorder: RetoucheView["recorder"]) => void {
  const readAgain = oneAtATime(async (id: string) => {
    const listed = await commands.listRecordings();
    if (listed.status === "error") {
      return;
    }
    const recording = listed.data.find((one) => one.id === id);
    if (recording) {
      await read(transcripts, recording);
    } else {
      transcripts.set(withoutSilent(transcripts.get(), id));
    }
  });
  let live: { id: string; linesWritten: number } | null = null;

  return (recorder) => {
    if (recorder.kind === "recording") {
      const { id, linesWritten } = recorder;
      if (live?.id !== id || live.linesWritten !== linesWritten) {
        live = { id, linesWritten };
        readAgain(id);
      }
    } else if (recorder.kind === "idle" && live) {
      readAgain(live.id);
      live = null;
    }
  };
}
