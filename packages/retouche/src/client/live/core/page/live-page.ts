import { LIVE_MAX_STAMPS } from "../../../../live/live-protocol";
import type { VoiceElement } from "../../../../protocol";
import { readStamp, STAMP_ATTRIBUTE } from "../../../../stamp/stamp";
import type {
  ElementReading,
  PageReader,
} from "../../../voice/record/page-reader";
import {
  MAX_TEXT_CHARS,
  roleOf,
} from "../../../voice/record/pointing/point-target";
import {
  FIELDS,
  isButtonInput,
  isWithin,
  MASKED,
  openText,
  shownAncestry,
} from "./concealed";
import { FIELD_COVER } from "./field-cover";

interface PlacedStamp {
  blob: string;
  value: string;
}

function stampOf(element: Element): PlacedStamp | null {
  const value = element.getAttribute(STAMP_ATTRIBUTE) ?? "";
  const stamp = readStamp(value);
  return stamp && { blob: stamp.blob, value };
}

/** The element's own stamp, or null when a library drew it, then those of the nearest elements around it written in other files. */
export function stampsOf(element: Element): (string | null)[] {
  const own = stampOf(element);
  const byBlob = new Map<string, string>();
  for (const each of shownAncestry(element)) {
    const stamp = stampOf(each);
    if (stamp && !byBlob.has(stamp.blob)) {
      byBlob.set(stamp.blob, stamp.value);
    }
  }
  const stamps = [...byBlob.values()];
  return stamps.length === 0 || own !== null
    ? stamps.slice(0, LIVE_MAX_STAMPS)
    : [null, ...stamps].slice(0, LIVE_MAX_STAMPS);
}

function short(text: string | null): string | null {
  return text?.slice(0, MAX_TEXT_CHARS) ?? null;
}

// What a field holds, as its own label could repeat it.
function enteredText(field: Element): string {
  if (field instanceof HTMLInputElement) {
    return isButtonInput(field) ? "" : field.value;
  }
  if (field instanceof HTMLTextAreaElement) {
    return field.value;
  }
  return field instanceof HTMLSelectElement
    ? (field.selectedOptions[0]?.text ?? "")
    : field.textContent.trim();
}

function fieldReading(field: Element): ElementReading {
  const label = field.getAttribute("aria-label");
  const entered = enteredText(field);
  return {
    ariaLabel:
      entered !== "" && label?.includes(entered) === true ? null : short(label),
    placeholder: short(field.getAttribute("placeholder")),
    textContent: "",
  };
}

function openReading(element: Element): ElementReading {
  const [, ...around] = shownAncestry(element);
  const isHeld = around.some((each) => each.matches(FIELDS));
  if (isHeld || isWithin(element, MASKED)) {
    return { ariaLabel: null, placeholder: null, textContent: "" };
  }
  return element.matches(FIELDS)
    ? fieldReading(element)
    : {
        ariaLabel: short(element.getAttribute("aria-label")),
        placeholder: short(element.getAttribute("placeholder")),
        textContent: openText(element, MAX_TEXT_CHARS),
      };
}

function stampedFacts(element: Element): VoiceElement {
  return {
    ...openReading(element),
    callSite: null,
    component: null,
    componentSite: null,
    role: short(roleOf(element)),
    stamps: stampsOf(element),
    tag: element.localName,
  };
}

/** A page in production: what people typed and what the app masked stay out of the recording. */
export const LIVE_PAGE: PageReader = {
  // A query or a hash can carry a token, an email address or a search.
  address: () => location.pathname,
  cover: FIELD_COVER,
  facts: stampedFacts,
  locate: () => {
    // The stamps are on the element already.
  },
  reading: openReading,
};
