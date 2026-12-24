import { onViewportChange } from "../../picker/aim/visible-viewport";

export const KEYBOARD_INSET_VAR = "--live-keyboard";

// A phone's keyboard covers the bottom of the page without resizing it. A pinch zoom shrinks the
// visible part too, but covers nothing.
function coveredByKeyboard(): number {
  const view = window.visualViewport;
  if (view?.scale !== 1) {
    return 0;
  }
  const { clientHeight } = document.documentElement;
  return Math.max(0, clientHeight - view.offsetTop - view.height);
}

export function liftAboveKeyboard(
  root: HTMLElement | null
): (() => void) | undefined {
  if (!root) {
    return;
  }
  const lift = () => {
    root.style.setProperty(KEYBOARD_INSET_VAR, `${coveredByKeyboard()}px`);
  };
  lift();
  return onViewportChange(lift);
}
