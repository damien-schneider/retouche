export const MASKED = "[data-retouche-mask]";

/** What people type or choose. A read-only editor still shows what someone typed. */
export const FIELDS = "input, textarea, select, [contenteditable]";

const CONCEALED = `${MASKED}, ${FIELDS}`;

// Their text is never on screen, and frameworks leave the page's data in some of them.
const UNREAD = `${CONCEALED}, noscript, script, style, template`;

const BUTTON_TYPES = new Set(["button", "image", "reset", "submit"]);

/** Its value is what the button is called, not something typed. */
export function isButtonInput(field: Element): boolean {
  return field instanceof HTMLInputElement && BUTTON_TYPES.has(field.type);
}

function shownParent(node: Element | Text): Element | null {
  const holder = node.assignedSlot ?? node.parentElement;
  if (holder) {
    return holder;
  }
  const root = node.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
}

/** The element, then all that holds it on screen, out through slots and shadow roots. */
export function shownAncestry(element: Element): Element[] {
  const ancestry: Element[] = [];
  for (let each: Element | null = element; each; each = shownParent(each)) {
    ancestry.push(each);
  }
  return ancestry;
}

export function isWithin(element: Element, selector: string): boolean {
  return shownAncestry(element).some((each) => each.matches(selector));
}

function isSlottedIntoConcealed(node: Element | Text): boolean {
  return node.assignedSlot !== null && isWithin(node.assignedSlot, CONCEALED);
}

function readability(node: Node): number {
  if (node instanceof Text) {
    return isSlottedIntoConcealed(node)
      ? NodeFilter.FILTER_REJECT
      : NodeFilter.FILTER_ACCEPT;
  }
  return node instanceof Element &&
    (node.matches(UNREAD) || isSlottedIntoConcealed(node))
    ? NodeFilter.FILTER_REJECT
    : NodeFilter.FILTER_SKIP;
}

/** The first `length` characters of what the element says, without what is masked or typed in it. */
export function openText(element: Element, length: number): string {
  if (isWithin(element, CONCEALED)) {
    return "";
  }
  const walker = document.createTreeWalker(
    element,
    NodeFilter.SHOW_ELEMENT + NodeFilter.SHOW_TEXT,
    readability
  );
  let text = "";
  while (text.length < length && walker.nextNode()) {
    text += walker.currentNode.nodeValue ?? "";
  }
  return text.slice(0, length);
}
