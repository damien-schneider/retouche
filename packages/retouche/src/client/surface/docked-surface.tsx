import type { ReactNode } from "react";

import type { PanelHandles } from "../panel/panel";
import { usePanelResize } from "./gestures/use-panel-resize";
import { useSheetDrag } from "./gestures/use-sheet-drag";
import { type GripProps, useSnapDrag } from "./gestures/use-snap-drag";
import { Surface } from "./surface";
import type { Dock } from "./use-dock";

/** The bar and the panel it opens into, dragged and resized as one surface. */
export function DockedSurface({
  renderBar,
  dock,
  isOpen,
  onClose,
  renderPanel,
}: {
  renderBar: (grip: GripProps) => ReactNode;
  dock: Dock;
  isOpen: boolean;
  onClose: () => void;
  renderPanel: (handles: PanelHandles) => ReactNode;
}) {
  const { gripProps, surfaceRef } = useSnapDrag({ dock, isOpen });
  const resize = usePanelResize({ dock, surfaceRef });
  const sheet = useSheetDrag({ dock, onClose, surfaceRef });
  return (
    <Surface dock={dock} isOpen={isOpen} ref={surfaceRef} resize={resize}>
      {renderBar(gripProps)}
      {renderPanel({ grip: gripProps, sheet })}
    </Surface>
  );
}
