import { expect, test } from "vitest";

import {
  conversationsOf,
  NO_TRANSCRIPTS,
  type Transcript,
  type Transcripts,
  withoutRecordings,
  withoutSilent,
  withTranscript,
  withTranscripts,
} from "./transcripts";

function transcript(
  startedAt: number,
  { continues }: { continues?: string } = {}
): Transcript {
  const id = String(startedAt);
  return {
    content: {
      kind: "seen",
      view: {
        answers: [],
        conversationId: continues ?? id,
        isLive: false,
        lengthMs: 0,
      },
    },
    id,
    startedAt,
  };
}

function reading(selectedId: string, ...all: Transcript[]): Transcripts {
  return { ...withTranscripts(NO_TRANSCRIPTS, all), selectedId };
}

/** Each conversation as the recordings it is made of. */
function told({ all }: Transcripts): string[] {
  return conversationsOf(all).map(({ recordings }) =>
    recordings.map(({ id }) => id).join(" ")
  );
}

test("the last recording comes first, in whatever order they are read", () => {
  const transcripts = reading("2", transcript(1), transcript(3), transcript(2));

  expect(told(transcripts)).toStrictEqual(["3", "2", "1"]);
});

test("a conversation gone on with is told from its start, before the ones left since", () => {
  const transcripts = reading(
    "1",
    transcript(4, { continues: "1" }),
    transcript(3),
    transcript(2, { continues: "1" }),
    transcript(1)
  );

  expect(told(transcripts)).toStrictEqual(["1 2 4", "3"]);
});

test("one whose start was deleted after a week stays one conversation", () => {
  const transcripts = reading(
    "1",
    transcript(2, { continues: "1" }),
    transcript(3, { continues: "1" })
  );

  expect(told(transcripts)).toStrictEqual(["2 3"]);
});

test("a recording made since takes the place of what is read, once", () => {
  const started = withTranscript(reading("1", transcript(1)), transcript(2));
  expect(started.selectedId).toBe("2");

  const back = { ...started, selectedId: "1" };
  expect(withTranscript(back, transcript(2)).selectedId).toBe("1");
});

test("going on with a conversation keeps it in view", () => {
  const before = reading("1", transcript(1), transcript(2));

  const after = withTranscript(before, transcript(3, { continues: "1" }));

  expect(after.selectedId).toBe("1");
});

test("a new conversation stays empty until something is recorded", () => {
  const asked = {
    ...reading("1", transcript(1), transcript(2)),
    selectedId: null,
  };

  expect(withTranscript(asked, transcript(1)).selectedId).toBeNull();
  expect(withTranscript(asked, transcript(3)).selectedId).toBe("3");
});

test.each([
  ["the one made just before", "2", "1"],
  ["the one made just after, for the oldest", "1", "2"],
])("deleting what is read shows %s", (_, deleted, shown) => {
  const transcripts = reading(
    deleted,
    transcript(1),
    transcript(2),
    transcript(3)
  );

  expect(withoutRecordings(transcripts, [deleted]).selectedId).toBe(shown);
});

test("deleting another one, or a part of it, changes nothing of what is read", () => {
  const transcripts = reading(
    "1",
    transcript(1),
    transcript(2),
    transcript(3, { continues: "1" })
  );

  expect(withoutRecordings(transcripts, ["2"]).selectedId).toBe("1");
  expect(withoutRecordings(transcripts, ["1"]).selectedId).toBe("1");
  expect(withoutRecordings(transcripts, ["gone"])).toStrictEqual(transcripts);
});

test("a recording without a word leaves a new conversation to begin, or the one it went on with", () => {
  const before = transcript(1);

  const begun = reading("2", before, transcript(2));
  expect(withoutSilent(begun, "2")).toMatchObject({
    all: [before],
    selectedId: null,
  });

  const resumed = reading("1", before, transcript(2, { continues: "1" }));
  expect(withoutSilent(resumed, "2")).toMatchObject({
    all: [before],
    selectedId: "1",
  });
});

test("the app opens on a new conversation, and shows what is recorded since", () => {
  const opened = { ...NO_TRANSCRIPTS, openedAt: 3 };

  const listed = withTranscripts(opened, [transcript(2), transcript(1)]);
  expect(listed.selectedId).toBeNull();
  expect(withTranscript(listed, transcript(4)).selectedId).toBe("4");
});
