import type { VoiceElement, VoiceSession } from "../../../protocol";

// An element a library drew has no line of its own: the code around it says where it is.
function isLocated({ around, callSite }: VoiceElement): boolean {
  return callSite !== null || (around ?? []).length > 0;
}

function reasonOf(
  unlocated: VoiceSession["moments"],
  isRepository: boolean
): string {
  if (!isRepository) {
    return "This folder is in no Git repository: run the command in your app's folder.";
  }
  const areUnstamped = unlocated.every(
    ({ element }) => (element.stamps ?? []).length === 0
  );
  return areUnstamped
    ? "The site was built without Retouche's source stamps."
    : "Their code is not in this clone: run `git fetch`, then open the file again.";
}

/** How many elements pointed at lead to no code, and why. Null when all of them do. */
export function unlocatedText(
  { moments, passages }: VoiceSession,
  isRepository: boolean
): string | null {
  const pointed = new Set(passages.flatMap(({ momentIds }) => momentIds));
  const shown = moments.filter(({ id }) => pointed.has(id));
  const unlocated = shown.filter(({ element }) => !isLocated(element));
  return unlocated.length === 0
    ? null
    : `${unlocated.length} of ${shown.length} elements pointed at could not be found in the code. ${reasonOf(unlocated, isRepository)}`;
}
