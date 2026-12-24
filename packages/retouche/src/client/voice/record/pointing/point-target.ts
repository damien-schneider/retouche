// A pointed page container can hold megabytes of text, resent with every moment, and a record
// past the dev route's body limit would never save. Views and prompts read its first 80 characters.
export const MAX_TEXT_CHARS = 1000;

const INTERACTIVE = [
  "a",
  "button",
  "input",
  "label",
  "select",
  "summary",
  "textarea",
  ...["button", "checkbox", "link", "menuitem", "switch", "tab"].map(
    (role) => `[role="${role}"]`
  ),
].join(", ");

const IMPLICIT_ROLES = new Map(
  Object.entries({
    article: "article",
    aside: "complementary",
    button: "button",
    dialog: "dialog",
    footer: "contentinfo",
    form: "form",
    h1: "heading",
    h2: "heading",
    h3: "heading",
    h4: "heading",
    h5: "heading",
    h6: "heading",
    header: "banner",
    hr: "separator",
    img: "img",
    li: "listitem",
    main: "main",
    nav: "navigation",
    ol: "list",
    option: "option",
    progress: "progressbar",
    section: "region",
    select: "combobox",
    table: "table",
    textarea: "textbox",
    ul: "list",
  })
);

const INPUT_ROLES = new Map(
  Object.entries({
    button: "button",
    checkbox: "checkbox",
    hidden: null,
    image: "button",
    number: "spinbutton",
    radio: "radio",
    range: "slider",
    reset: "button",
    search: "searchbox",
    submit: "button",
  })
);

export function pointTarget(element: Element): Element {
  const control = element.closest(INTERACTIVE);
  if (control) {
    return control;
  }
  return element instanceof SVGElement
    ? (element.closest("svg") ?? element)
    : element;
}

export function roleOf(element: Element): string | null {
  const explicit = element.getAttribute("role");
  if (explicit !== null && explicit !== "") {
    return explicit;
  }
  if (element instanceof HTMLInputElement) {
    const role = INPUT_ROLES.get(element.type);
    return role === undefined ? "textbox" : role;
  }
  if (element instanceof HTMLAnchorElement) {
    return element.hasAttribute("href") ? "link" : null;
  }
  return IMPLICIT_ROLES.get(element.localName) ?? null;
}
