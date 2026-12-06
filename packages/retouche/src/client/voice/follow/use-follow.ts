import { type Dispatch, type SetStateAction, useEffect, useState } from "react";

import { ENDPOINTS } from "../../../protocol";
import {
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

async function saveFollowMode(isFast: boolean): Promise<void> {
  try {
    await callDevRoute({
      body: { isFast },
      endpoint: ENDPOINTS.voiceFollow,
      schema: followModeSchema,
    });
  } catch {
    // The next poll shows the mode the server kept.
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
  const setFast = (isFast: boolean) => {
    setAnswer((current) => current && { ...current, isFast });
    void saveFollowMode(isFast);
  };
  if (!isOffered || answer === null) {
    return { followed: UNFOLLOWED, setFast };
  }
  const { isFast, isFollowing } = answer;
  const cards = answer.session === session ? answer.cards : {};
  return { followed: { cards, isFast, isFollowing }, setFast };
}
