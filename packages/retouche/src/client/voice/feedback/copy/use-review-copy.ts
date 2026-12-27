import type { ReviewItem } from "../../../../voice/review-items";
import type { Voice } from "../../voice";
import { composeFigure } from "../figure/figure-compose";
import { planFigure } from "../figure/figure-geometry";
import { type Copier, type CopyRequest, useCopier } from "./use-copier";

async function withFigure(options: {
  accent: string;
  item: ReviewItem;
  voice: Voice;
}): Promise<ReviewItem> {
  const { accent, item, voice } = options;
  const moment = item.moment;
  if (item.kind !== "feedback" || item.figure !== null || moment === null) {
    return item;
  }
  const shot = voice.session?.shots.find(({ id }) => id === moment.shotId);
  if (shot === undefined) {
    return item;
  }
  const imageUrl =
    voice.shotUrls.get(shot.id) ?? (await voice.actions.loadShot(shot.id));
  if (imageUrl === null) {
    return item;
  }
  const plan = planFigure({ moment, seed: item.id, shot });
  const png = await composeFigure({ accent, imageUrl, plan, shot });
  const figure =
    png === null
      ? null
      : await voice.actions.uploadFigure({
          feedback: item.id,
          image: png,
          moment: moment.id,
        });
  return figure === null ? item : { ...item, figure };
}

async function textWithFigures(
  { anchor, format, items }: CopyRequest,
  voice: Voice
): Promise<string> {
  const accent = getComputedStyle(anchor)
    .getPropertyValue("--rt-accent")
    .trim();
  return format(
    await Promise.all(
      items.map(async (item) => await withFigure({ accent, item, voice }))
    )
  );
}

/** Copies the feedback of a session, each with its marked screenshot saved in the project's folder. */
export function useReviewCopy(voice: Voice): Copier {
  return useCopier(async (request) => await textWithFigures(request, voice));
}
