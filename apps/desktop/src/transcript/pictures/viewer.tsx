import { IconButton } from "../../ui/buttons";
import { CloseIcon } from "../../ui/icons";
import { boxIn, type ElementCrop } from "./element-crop";
import { pictureAddress } from "./picture-address";

/** A picture opened from the conversation. */
export interface Viewed {
  /** Null when where the element is can't be told. */
  crop: ElementCrop | null;
  label: string;
  picture: string;
  recording: string;
}

interface ViewerProps {
  onClose: () => void;
  viewed: Viewed;
}

function openAsModal(dialog: HTMLDialogElement | null): void {
  if (dialog?.open === false) {
    dialog.showModal();
  }
}

export function Viewer({ onClose, viewed }: ViewerProps) {
  const { crop, label, picture, recording } = viewed;
  return (
    <dialog
      aria-label={label}
      className="viewer mx-auto mt-14 max-h-none max-w-none rounded-2xl bg-transparent backdrop:bg-black/70"
      closedby="any"
      onClose={onClose}
      onKeyDown={(event) => {
        // Escape closes the picture, not the transcript under it.
        event.stopPropagation();
      }}
      ref={openAsModal}
    >
      <div className="relative">
        <img
          alt={`The window that showed ${label}`}
          className="block max-h-[calc(100vh-8.75rem)] max-w-[calc(100vw-4rem)] rounded-xl"
          src={pictureAddress(recording, picture)}
        />
        {crop && (
          <span
            className="outline-pointed absolute rounded-md outline-2 outline-offset-[3px]"
            style={boxIn(crop.element, { ...crop.window, x: 0, y: 0 })}
          />
        )}
        <IconButton
          className="absolute top-2 right-2 bg-black/60 text-white hover:bg-black/80"
          label="Close"
          onClick={onClose}
        >
          <CloseIcon />
        </IconButton>
      </div>
    </dialog>
  );
}
