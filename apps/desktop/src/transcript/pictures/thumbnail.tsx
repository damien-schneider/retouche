import { useState } from "react";

import { PointerIcon } from "../../ui/icons";
import { boxIn, type ElementCrop } from "./element-crop";
import { pictureAddress } from "./picture-address";

const SIDE_PX = 36;
/** Twice the size drawn, for a sharp display. */
const SHARPNESS = 2;

interface ThumbnailProps {
  crop: ElementCrop | null;
  picture: string | undefined;
  recording: string;
}

/** The element, outlined as it was on the screen, with some room around it. Its whole window when where it is can't be told. */
export function Thumbnail({ crop, picture, recording }: ThumbnailProps) {
  const [isMissing, setIsMissing] = useState(false);
  if (picture === undefined || isMissing) {
    return (
      <span className="bg-fill text-soft grid size-9 shrink-0 place-items-center rounded-lg">
        <PointerIcon />
      </span>
    );
  }
  const giveUp = () => {
    setIsMissing(true);
  };
  return (
    <span className="bg-fill relative size-9 shrink-0 overflow-hidden rounded-lg">
      {crop === null ? (
        <img
          alt=""
          className="size-full object-cover"
          onError={giveUp}
          src={pictureAddress(recording, picture, 2 * SIDE_PX * SHARPNESS)}
        />
      ) : (
        <>
          <img
            alt=""
            className="absolute max-w-none"
            onError={giveUp}
            src={pictureAddress(recording, picture, pixelsFor(crop))}
            style={boxIn({ ...crop.window, x: 0, y: 0 }, crop.square)}
          />
          <span
            className="outline-pointed absolute rounded-[3px] outline-[1.5px] outline-offset-1"
            style={boxIn(crop.element, crop.square)}
          />
        </>
      )}
    </span>
  );
}

/** How large the whole window is drawn, for its square to be sharp. */
function pixelsFor({ square, window }: ElementCrop): number {
  const longest = Math.max(window.width, window.height);
  return Math.ceil((longest / square.width) * SIDE_PX * SHARPNESS);
}
