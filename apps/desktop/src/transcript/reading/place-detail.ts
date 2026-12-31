import type { Place } from "../../../../../packages/retouche/src/server/screen/recording/recording-events";

/** The page rather than the window, which often says the same with the name of the browser. */
export function placeDetail({ page, window }: Place): string {
  return page?.title ?? page?.url ?? window ?? "";
}
