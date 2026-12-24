import { type ReactElement, useRef } from "react";

import { ElementOutline } from "../../dots/element-outline";

export function PointedOutline({
  label,
  node,
}: {
  label: ReactElement | null;
  node: Element | null;
}) {
  const layerRef = useRef<HTMLDivElement>(null);
  return (
    <div aria-hidden="true" className="dt-voice-page" ref={layerRef}>
      <ElementOutline
        kind="pick"
        label={label}
        layerRef={layerRef}
        node={node}
        tone="override"
      />
    </div>
  );
}
