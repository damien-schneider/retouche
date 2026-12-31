import type { Transcript } from "./reading/transcripts";

/** Each answer the agent gets, until it has read everything. A field, so that ⌘A takes it and nothing else. */
export function ExactText({ recordings }: { recordings: Transcript[] }) {
  const read = recordings.flatMap(({ content }) =>
    content.kind === "seen"
      ? content.view.answers.map(({ text }) => text)
      : [content.reason]
  );
  return (
    <textarea
      aria-label="What your agent reads"
      className="hazy grow resize-none px-[max(2rem,calc(50%-20rem))] pt-15 pb-28 font-mono text-xs/5 wrap-anywhere outline-none select-text"
      readOnly
      spellCheck={false}
      value={read.join("\n\n\n")}
    />
  );
}
