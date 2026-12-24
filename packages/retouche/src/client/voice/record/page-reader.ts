import type { VoiceElement } from "../../../protocol";
import type { CaptureCover } from "./screens/snapdom-capture";

/** What an element says to someone reading the page. */
export interface ElementReading {
  ariaLabel: string | null;
  placeholder: string | null;
  textContent: string;
}

/** All that a recording reads from the page around it. */
export interface PageReader {
  /** The address stored with what is said, pointed at and pictured. */
  address: () => string;
  /** Null where a picture may show the whole page. */
  cover: CaptureCover | null;
  facts: (element: Element) => VoiceElement;
  /** Starts looking for the element's source, for facts read later. */
  locate: (element: Element, components: readonly string[]) => void;
  reading: (element: Element) => ElementReading;
}
