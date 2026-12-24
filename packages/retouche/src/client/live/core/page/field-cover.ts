import { z } from "zod";

import type { CaptureCover } from "../../../voice/record/screens/snapdom-capture";
import { FIELDS, isButtonInput, isWithin, MASKED } from "./concealed";

// snapdom types its map of copies to their originals as unknown. A function, as a server may load this module, where no Node exists.
function copiesSchema() {
  return z.map(z.instanceof(Node), z.instanceof(Node));
}

// These show their value as a position or a colour, which no empty value hides.
const DRAWN_TYPES: ReadonlySet<string> = new Set(["color", "range"]);

function setFirmly(element: HTMLElement, styles: Record<string, string>): void {
  for (const [name, value] of Object.entries(styles)) {
    element.style.setProperty(name, value, "important");
  }
}

// A field sized by what it holds would shrink once empty, and move the page around it.
function holdBox(copy: HTMLElement, field: HTMLElement): void {
  setFirmly(copy, {
    "box-sizing": "border-box",
    height: `${field.offsetHeight}px`,
    width: `${field.offsetWidth}px`,
    ...(getComputedStyle(field).display === "inline" && {
      display: "inline-block",
    }),
  });
}

function emptyInput(copy: HTMLInputElement): void {
  copy.removeAttribute("checked");
  copy.removeAttribute("value");
  copy.checked = false;
  copy.indeterminate = false;
  copy.value = "";
}

function emptyField(copy: HTMLElement, field: HTMLElement): void {
  if (field instanceof HTMLInputElement) {
    // Where a browser draws a field badly, snapdom stands another element in for it, value included.
    if (copy instanceof HTMLInputElement && !DRAWN_TYPES.has(field.type)) {
      emptyInput(copy);
    } else {
      copy.replaceChildren();
      setFirmly(copy, { visibility: "hidden" });
    }
    return;
  }
  copy.replaceChildren();
  if (copy instanceof HTMLTextAreaElement) {
    copy.value = "";
  }
}

function coverField(copy: Node, field: Element): void {
  if (isButtonInput(field)) {
    return;
  }
  if (!(copy instanceof HTMLElement && field instanceof HTMLElement)) {
    throw new TypeError(`Retouche can't empty a copy of <${field.localName}>.`);
  }
  holdBox(copy, field);
  emptyField(copy, field);
}

function coverFields(context: { nodeMap?: unknown }): void {
  if (isWithin(document.body, `${MASKED}, ${FIELDS}`)) {
    throw new Error("The whole page is masked.");
  }
  for (const [copy, original] of copiesSchema().parse(context.nodeMap)) {
    if (original instanceof Element && original.matches(FIELDS)) {
      coverField(copy, original);
    }
  }
}

/** Fields keep their box and lose their value, on the copy that is painted. */
export const FIELD_COVER: CaptureCover = {
  // A frame is captured from inside, where these rules don't reach.
  hidden: [MASKED, "iframe", "object", "embed"],
  plugin: { afterClone: coverFields, name: "retouche-field-cover" },
};
