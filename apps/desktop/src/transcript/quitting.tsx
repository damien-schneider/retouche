import { Busy } from "../ui/busy";
import { openAsModal } from "../ui/open-as-modal";

/** Over the whole window, and over a picture opened from it: nothing in it can be used any more. */
export function Quitting() {
  return (
    <dialog
      className="bg-surface/95 text-ink size-full max-h-none max-w-none text-[0.9375rem] font-semibold transition-opacity duration-150 outline-none backdrop:bg-transparent open:grid open:place-items-center starting:open:opacity-0"
      closedby="none"
      ref={openAsModal}
    >
      <Busy>Quitting…</Busy>
    </dialog>
  );
}
