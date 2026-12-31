import { convertFileSrc } from "@tauri-apps/api/core";
import { useState } from "react";

import type { Place } from "../../../../../packages/retouche/src/server/screen/recording/recording-events";
import { WindowIcon } from "../../ui/icons";
import { placeDetail } from "../reading/place-detail";

/** Where everything after it happened. */
export function PlaceLine({ place }: { place: Place }) {
  const folder = place.page?.folder ?? place.app.folder;
  return (
    <div className="text-small text-soft flex min-w-0 items-center gap-1.5">
      <AppIcon path={place.app.path} />
      <span className="text-ink shrink-0 font-semibold">{place.app.name}</span>
      <span className="truncate" title={place.page?.url ?? place.window}>
        {placeDetail(place)}
      </span>
      {folder !== undefined && (
        <span
          className="bg-fill ml-auto max-w-1/2 shrink-0 truncate rounded-full px-2 py-0.5"
          title={`Its code is in ${folder}`}
        >
          {lastFolder(folder)}
        </span>
      )}
    </div>
  );
}

function lastFolder(path: string): string {
  return path.split("/").findLast((name) => name !== "") ?? path;
}

export function AppIcon({ path }: { path: string | undefined }) {
  const [isMissing, setIsMissing] = useState(false);
  return path === undefined || isMissing ? (
    <WindowIcon />
  ) : (
    <img
      alt=""
      className="size-4 shrink-0"
      onError={() => {
        setIsMissing(true);
      }}
      src={convertFileSrc(path, "app-icon")}
    />
  );
}
