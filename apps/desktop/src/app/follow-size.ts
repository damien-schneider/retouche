/** For the `ref` of an element: tells the size it is drawn at, then each new one. */
export function followSize(tell: (size: DOMRect) => void) {
  return (element: HTMLElement | null): (() => void) => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) {
        tell(entry.target.getBoundingClientRect());
      }
    });
    if (element) {
      observer.observe(element);
    }
    return () => {
      observer.disconnect();
    };
  };
}
