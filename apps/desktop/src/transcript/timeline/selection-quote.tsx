import type { Selected } from "../../../../../packages/retouche/src/server/screen/recording/recording-events";

export function SelectionQuote({ selected }: { selected: Selected }) {
  return (
    <figure className="bg-fill w-fit max-w-[88%] rounded-xl px-3.5 py-2.5">
      <figcaption
        className="text-small text-soft truncate"
        title={selected.code?.file}
      >
        {title(selected)}
      </figcaption>
      <blockquote className="mt-1 line-clamp-6 font-mono text-xs/5 wrap-anywhere whitespace-pre-wrap select-text">
        {selected.text}
      </blockquote>
    </figure>
  );
}

function title({ code }: Selected): string {
  if (!code) {
    return "Selected";
  }
  const file = code.file.split("/").at(-1) ?? code.file;
  return code.firstLine === code.lastLine
    ? `Selected in ${file}, line ${code.firstLine}`
    : `Selected in ${file}, lines ${code.firstLine} to ${code.lastLine}`;
}
