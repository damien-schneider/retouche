import type { Hearing } from "../app/contract.gen";
import { Busy } from "../ui/busy";

interface PreparingProps {
  /** From 0 to 1, while the system downloads a language. */
  download: number | null;
  hearing: Hearing | null;
}

export function Preparing({ download, hearing }: PreparingProps) {
  if (download !== null) {
    return (
      <span className="flex flex-col gap-1" role="status">
        Downloading…
        <progress
          aria-label="Download"
          className="bg-fill-strong [&::-webkit-progress-value]:bg-ink h-1 w-full appearance-none overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:transition-[width]"
          value={download}
        />
      </span>
    );
  }
  return (
    <Busy>
      {hearing?.kind === "mistral-on-this-mac"
        ? "Loading Mistral…"
        : "Starting…"}
    </Busy>
  );
}
