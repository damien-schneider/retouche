import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { stopEventsAtHost, WIDGET_MARKER } from "../widget-events";

function mountShadowHost(onRoot: (root: ShadowRoot) => void): () => void {
  const host = document.createElement("div");
  host.setAttribute(WIDGET_MARKER, "");
  stopEventsAtHost(host);
  document.body.append(host);
  onRoot(host.attachShadow({ mode: "open" }));
  return () => {
    host.remove();
  };
}

export function ShadowPortal({
  children,
  styles,
}: {
  children: ReactNode;
  styles: string;
}) {
  // One per portal: an app in development can show the dev overlay and live recording at once.
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  useEffect(() => mountShadowHost(setRoot), []);
  return root
    ? createPortal(
        <>
          <style>{styles}</style>
          {children}
        </>,
        root
      )
    : null;
}
