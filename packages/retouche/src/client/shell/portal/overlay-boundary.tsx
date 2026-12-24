import { Component, type CSSProperties, type ReactElement } from "react";

// Inline, since the overlay's own styles are gone with it, and in system colors,
// which stay readable in light and dark.
const CRASH_STYLE: CSSProperties = {
  all: "initial",
  background: "Canvas",
  border: "1px solid GrayText",
  borderRadius: 8,
  bottom: 16,
  color: "CanvasText",
  colorScheme: "light dark",
  font: "13px/1.4 system-ui, sans-serif",
  maxWidth: "calc(100vw - 32px)",
  padding: "8px 12px",
  position: "fixed",
  right: 16,
  zIndex: 2_147_483_647,
};

interface BoundaryProps {
  children: ReactElement;
  onCrash: (error: Error) => void;
}

// Without it, an error in the overlay reaches the app's root and React unmounts the whole app.
export class OverlayBoundary extends Component<
  BoundaryProps,
  { hasCrashed: boolean }
> {
  static getDerivedStateFromError() {
    return { hasCrashed: true };
  }

  constructor(props: BoundaryProps) {
    super(props);
    this.state = { hasCrashed: false };
  }

  override componentDidCatch(error: Error) {
    this.props.onCrash(error);
  }

  override render() {
    return this.state.hasCrashed ? (
      <div role="status" style={CRASH_STYLE}>
        Retouche crashed. Reload the page to bring it back.
      </div>
    ) : (
      this.props.children
    );
  }
}
