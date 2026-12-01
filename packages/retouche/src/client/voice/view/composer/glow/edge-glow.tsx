import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { REDUCED_MOTION } from "../../../../styles/tokens";
import type { VoiceFeed } from "../../../voice";
import { type GlowLoop, startGlow } from "./glow-loop";

function GlowCanvas({
  anchor,
  feed,
  isOn,
}: {
  anchor: HTMLElement;
  feed: VoiceFeed;
  isOn: boolean;
}) {
  const glow = useRef<GlowLoop | null>(null);
  useEffect(() => {
    glow.current?.turn(isOn);
  }, [isOn]);
  const surface = anchor.closest(".dt-surface");
  const stage = anchor.closest(".dt-stage");
  if (!(surface instanceof HTMLElement && stage)) {
    return null;
  }
  return createPortal(
    <canvas
      aria-hidden="true"
      className="dt-voice-glow-canvas"
      ref={(canvas) => {
        if (!canvas) {
          return;
        }
        const loop = startGlow(canvas, { anchor, feed, surface });
        glow.current = loop;
        return () => {
          loop?.stop();
          glow.current = null;
        };
      }}
    />,
    stage
  );
}

export function EdgeGlow({ feed, isOn }: { feed: VoiceFeed; isOn: boolean }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const isDrawn =
    "WebGL2RenderingContext" in window && !matchMedia(REDUCED_MOTION).matches;
  return (
    <div
      aria-hidden="true"
      className="dt-voice-glow"
      data-on={isOn}
      ref={(root) => {
        if (!root) {
          return;
        }
        setAnchor(root);
        const show = () => {
          root.style.setProperty("--level", feed.read().level.toFixed(2));
        };
        show();
        return feed.subscribe(show);
      }}
    >
      {isDrawn && anchor && (
        <GlowCanvas anchor={anchor} feed={feed} isOn={isOn} />
      )}
    </div>
  );
}
