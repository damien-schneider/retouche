import type { PointedMoment } from "../../../../../packages/retouche/src/server/screen/recording/recording-story";
import { elementCrop } from "../pictures/element-crop";
import { Thumbnail } from "../pictures/thumbnail";
import type { Viewed } from "../pictures/viewer";
import { momentSpan } from "../reading/timeline";
import type { Aim } from "./track/tape";

interface ElementCardProps {
  isLit: boolean;
  moment: PointedMoment;
  onAim: (aim: Aim) => void;
  onView: (viewed: Viewed) => void;
  recording: string;
}

export function ElementCard(props: ElementCardProps) {
  const { isLit, moment, onAim, onView, recording } = props;
  const { pictures, pointed, windowFrame } = moment;
  const [picture] = pictures;
  const crop = windowFrame && elementCrop(pointed.element.frame, windowFrame);
  const { role } = pointed.element;
  const name = pointed.element.label === "" ? role : pointed.element.label;
  const around = outer(pointed.inside);
  const aim = () => {
    onAim({ ...momentSpan(moment), momentId: pointed.id });
  };
  return (
    <button
      aria-disabled={picture === undefined}
      className="bg-fill data-lit:bg-fill-strong flex max-w-64 items-center gap-2 rounded-xl p-1 pr-3 text-left transition-colors"
      data-lit={isLit || undefined}
      onClick={() => {
        if (picture !== undefined) {
          onView({
            crop,
            label: name,
            picture,
            recording,
          });
        }
      }}
      onFocus={aim}
      onPointerOver={aim}
      title={name === role ? undefined : around}
      type="button"
    >
      <Thumbnail crop={crop} picture={picture} recording={recording} />
      <span className="min-w-0">
        <span className="block truncate font-medium">{name}</span>
        <span className="text-small text-soft block truncate">
          {[
            moment.kind === "click" ? "Clicked" : "",
            name === role ? around : role,
          ]
            .filter((part) => part !== undefined && part !== "")
            .join(" · ")}
        </span>
      </span>
    </button>
  );
}

/** What the element is in, for one whose name says little. */
function outer(inside: PointedMoment["pointed"]["inside"]): string | undefined {
  const named = inside.find(({ label }) => label !== undefined && label !== "");
  return named?.label === undefined ? undefined : `In ${named.label}`;
}
