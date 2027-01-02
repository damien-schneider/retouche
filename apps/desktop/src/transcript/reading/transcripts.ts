import type { AgentView } from "../../../../../packages/retouche/src/server/screen/seen/agent-view";

export type Content =
  | { kind: "seen"; view: AgentView }
  | { kind: "unreadable"; reason: string };

/** A recording still on this computer, as an agent sees it. */
export interface Transcript {
  content: Content;
  id: string;
  /** In milliseconds since 1970. */
  startedAt: number;
}

/** Recordings that go on from one another. */
export interface Conversation {
  /** Of its first recording, which may be deleted by now. */
  id: string;
  lastStartedAt: number;
  /** In the order they were made. */
  recordings: Transcript[];
}

export interface Transcripts {
  /** The last one first. */
  all: Transcript[];
  /** Why the recordings can't be listed. */
  failure: string | null;
  /** Whether `all` holds everything there is. */
  isLoaded: boolean;
  /** When the app opened, in milliseconds since 1970. */
  openedAt: number;
  /** The conversation that is read. Null for a new one, until something is recorded. */
  selectedId: string | null;
  trash: Trash | null;
}

/** What the last deletion came to, while it is told. */
export interface Trash {
  conversation: Conversation;
  /** Leaving, it is hidden, and really moved unless the person takes it back in time. */
  state: "leaving" | "refused";
}

export const NO_TRANSCRIPTS: Transcripts = {
  all: [],
  failure: null,
  isLoaded: false,
  openedAt: 0,
  selectedId: null,
  trash: null,
};

export function isLive({ content }: Transcript): boolean {
  return content.kind === "seen" && content.view.isLive;
}

/** Of the recordings that can be read. */
export function viewsOf({ recordings }: Conversation): AgentView[] {
  return recordings.flatMap(({ content }) =>
    content.kind === "seen" ? [content.view] : []
  );
}

function conversationId({ content, id }: Transcript): string {
  return content.kind === "seen" ? content.view.conversationId : id;
}

/** The one recorded last comes first, as `all` does. */
export function conversationsOf(all: Transcript[]): Conversation[] {
  return [...Map.groupBy(all, conversationId)].map(([id, recordings]) => ({
    id,
    lastStartedAt: Math.max(...recordings.map(({ startedAt }) => startedAt)),
    recordings: recordings.toReversed(),
  }));
}

/**
 * A recording made since takes the place of what is read: it is what the person does now. The ones from
 * before the app opened are only listed.
 */
export function withTranscript(
  transcripts: Transcripts,
  read: Transcript
): Transcripts {
  const isMadeSince =
    read.startedAt >= transcripts.openedAt &&
    transcripts.all.every(({ startedAt }) => startedAt < read.startedAt);
  return {
    ...transcripts,
    all: [...transcripts.all.filter(({ id }) => id !== read.id), read].toSorted(
      (one, other) => other.startedAt - one.startedAt
    ),
    selectedId: isMadeSince ? conversationId(read) : transcripts.selectedId,
  };
}

export function withTranscripts(
  transcripts: Transcripts,
  read: Transcript[]
): Transcripts {
  let together = transcripts;
  for (const transcript of read) {
    together = withTranscript(together, transcript);
  }
  return together;
}

/** A recording without a word is not kept. What is said next goes where it would have gone without it. */
export function withoutSilent(
  transcripts: Transcripts,
  id: string
): Transcripts {
  const left = withoutRecordings(transcripts, [id]);
  return left.selectedId === transcripts.selectedId
    ? left
    : { ...left, selectedId: null };
}

/** Once nothing is left of the conversation that is read, the one made just before is, as in Mail. */
export function withoutRecordings(
  transcripts: Transcripts,
  gone: string[]
): Transcripts {
  const all = transcripts.all.filter(({ id }) => !gone.includes(id));
  const isRead = ({ id }: Conversation) => id === transcripts.selectedId;
  const index = conversationsOf(transcripts.all).findIndex(isRead);
  const left = conversationsOf(all);
  if (index === -1 || left.some(isRead)) {
    return { ...transcripts, all };
  }
  const next = left[index] ?? left.at(-1);
  return { ...transcripts, all, selectedId: next?.id ?? null };
}
