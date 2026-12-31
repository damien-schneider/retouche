import type { Seen } from "../../../../../packages/retouche/src/server/screen/seen/seen";
import { placeDetail } from "../reading/place-detail";
import { AppIcon } from "../timeline/place-line";

/** What the agent is told is on screen while the recording goes on. */
export function NowPill({ now }: { now: NonNullable<Seen["now"]> }) {
  const { place, pointed } = now;
  return (
    <div className="bg-fill text-small flex w-fit max-w-full items-center gap-1.5 rounded-full py-1.5 pr-3.5 pl-2.5">
      <span
        aria-hidden
        className="bg-record size-1.5 shrink-0 animate-pulse rounded-full"
      />
      <span className="text-soft shrink-0">On screen now</span>
      <AppIcon key={place.app.path} path={place.app.path} />
      <span className="truncate">
        {[place.app.name, placeDetail(place), pointed?.pointed.element.label]
          .filter((part) => part !== undefined && part !== "")
          .join(" · ")}
      </span>
    </div>
  );
}
