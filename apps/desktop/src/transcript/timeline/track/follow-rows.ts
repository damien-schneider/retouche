import type { RowPlace } from "./tape";

/** For the `ref` of a list: tells where each of its rows is drawn, then again whenever that changes. */
export function followRows(tell: (places: RowPlace[]) => void) {
  return (list: HTMLElement | null): (() => void) => {
    const observer = new ResizeObserver(() => {
      if (list) {
        tell(rowPlaces(list));
      }
    });
    if (list) {
      observer.observe(list);
    }
    return () => {
      observer.disconnect();
    };
  };
}

/** Read off the layout: a row still landing is told where it lands. */
function rowPlaces(list: HTMLElement): RowPlace[] {
  return [...list.children]
    .filter((row) => row instanceof HTMLElement)
    .map(({ offsetHeight, offsetTop }) => ({
      bottom: offsetTop + offsetHeight,
      top: offsetTop,
    }));
}
