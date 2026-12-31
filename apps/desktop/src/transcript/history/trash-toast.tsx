import { QuietButton } from "../../ui/buttons";
import type { Trash } from "../reading/transcripts";

interface TrashToastProps {
  onUndo: () => void;
  trash: Trash | null;
}

export function TrashToast({ onUndo, trash }: TrashToastProps) {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-20 flex justify-center"
      role="status"
    >
      {trash && (
        <div className="bg-surface inset-ring-line ease-land pointer-events-auto flex h-10 items-center gap-1 rounded-full pr-1.5 pl-4 shadow-lg inset-ring transition-[opacity,translate] duration-300 starting:translate-y-2 starting:opacity-0">
          {trash.state === "leaving" ? (
            <>
              Moving to the Trash
              <QuietButton className="h-7 font-semibold" onClick={onUndo}>
                Undo
              </QuietButton>
            </>
          ) : (
            <span className="text-problem pr-3">
              macOS did not move it to the Trash
            </span>
          )}
        </div>
      )}
    </div>
  );
}
