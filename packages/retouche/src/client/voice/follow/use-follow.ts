import { type Dispatch, type SetStateAction, useEffect, useState } from "react";

import { ENDPOINTS } from "../../../protocol";
import {
  type FollowMode,
  followModeSchema,
  voiceFollowSchema,
} from "../../../voice/follow-cards";
import { callDevRoute } from "../../route/dev-route";
import type { FollowView } from "../voice";

const POLL_EVERY_MS = 2000;

interface FollowAnswer extends FollowView {
  session: string;
}

interface Follow {
  followed: FollowView;
  setFast: (isFast: boolean) => void;
}

export const UNFOLLOWED: FollowView = {
  cards: {},
  isFast: false,
  isFollowing: false,
};

function usePolledFollow(
  isOffered: boolean,
  session: string
): [FollowAnswer | null, Dispatch<SetStateAction<FollowAnswer | null>>] {
  const [answer, setAnswer] = useState<FollowAnswer | null>(null);
  useEffect(() => {
    if (!isOffered) {
      return;
    }
    const aborter = new AbortController();
    const poll = async () => {
      const follow = await callDevRoute({
        endpoint: ENDPOINTS.voiceFollow,
        schema: voiceFollowSchema,
        search: new URLSearchParams(session === "" ? {} : { session }),
        signal: aborter.signal,
      }).catch(() => null);
      if (follow === null || aborter.signal.aborted) {
        return;
      }
      setAnswer({ ...follow, session });
    };
    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, POLL_EVERY_MS);
    return () => {
      aborter.abort();
      window.clearInterval(timer);
    };
  }, [isOffered, session]);
  return [answer, setAnswer];
}

// The mode the server kept, or null when it kept none.
async function saveFollowMode(mode: FollowMode): Promise<FollowMode | null> {
  try {
    return await callDevRoute({
      body: mode,
      endpoint: ENDPOINTS.voiceFollow,
      schema: followModeSchema,
    });
  } catch {
    return null;
  }
}

export function useFollow({
  isOffered,
  session,
}: {
  isOffered: boolean;
  session: string;
}): Follow {
  const [answer, setAnswer] = usePolledFollow(isOffered, session);
  // What a press asked for stands until the server answers it, over any poll read meanwhile.
  const [askedFast, setAskedFast] = useState<boolean | null>(null);
  const setFast = (asked: boolean) => {
    const save = async () => {
      setAskedFast(asked);
      const saved = await saveFollowMode({ isFast: asked });
      if (saved !== null) {
        setAnswer((current) => current && { ...current, ...saved });
      }
      setAskedFast((current) => (current === asked ? null : current));
    };
    void save();
  };
  if (!isOffered || answer === null) {
    return { followed: UNFOLLOWED, setFast };
  }
  const { isFollowing } = answer;
  const isFast = askedFast ?? answer.isFast;
  const cards = answer.session === session ? answer.cards : {};
  return { followed: { cards, isFast, isFollowing }, setFast };
}
