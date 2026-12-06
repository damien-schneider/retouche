import { type RefObject, useEffect, useRef, useState } from "react";

import { CodeScrollStops, type ScrollStops } from "../story-timeline";
import { BillingApp } from "./billing-app";
import { FakeOverlay } from "./fake-overlay";
import { EDGE } from "./scroll-edges";
import { StoryCursor } from "./story-cursor";

const CALL_SITE_NUDGE = -40;

// The short panel on a phone must scroll further than the nudge to show the
// call site's focused line and the prompt the cursor copies.
function useCodeScrollStops(
  viewport: RefObject<HTMLElement | null>
): ScrollStops {
  const [stops, setStops] = useState<ScrollStops>({ callSite: 0, end: 0 });
  useEffect(() => {
    const content = viewport.current?.querySelector("[data-code-scroll]");
    const frame = content?.parentElement;
    const copy = content?.querySelector('[data-cursor="copy"]');
    if (!(content instanceof HTMLElement && frame && copy)) {
      return;
    }
    const observer = new ResizeObserver(() => {
      const end = Math.min(0, frame.clientHeight - content.offsetHeight);
      const copyBottom =
        copy.getBoundingClientRect().bottom -
        content.getBoundingClientRect().top;
      const showsCopy = frame.clientHeight - EDGE - copyBottom;
      setStops({
        callSite: Math.max(end, Math.min(CALL_SITE_NUDGE, showsCopy)),
        end,
      });
    });
    observer.observe(frame);
    observer.observe(content);
    return () => {
      observer.disconnect();
    };
  }, [viewport]);
  return stops;
}

export function StoryStage() {
  const viewport = useRef<HTMLDivElement>(null);
  const codeScrollStops = useCodeScrollStops(viewport);
  return (
    <div
      aria-hidden="true"
      className="relative h-[540px] select-none @2xl:h-[488px]"
      ref={viewport}
    >
      <CodeScrollStops value={codeScrollStops}>
        <BillingApp />
        <FakeOverlay />
        <StoryCursor viewport={viewport} />
      </CodeScrollStops>
    </div>
  );
}
