import { afterEach, describe, expect, it } from "vitest";

import { elementFacts } from "./element-facts";

afterEach(() => {
  document.body.replaceChildren();
});

describe("recording what a pointed element reads as", () => {
  it("keeps the page's text and attributes as they are", () => {
    const text = `\n  Read the docs\n  ${"word ".repeat(40)}`;
    const link = document.createElement("a");
    link.setAttribute("aria-label", "  Docs  ");
    link.textContent = text;
    document.body.append(link);

    expect(elementFacts(link)).toMatchObject({
      ariaLabel: "  Docs  ",
      placeholder: null,
      textContent: text,
    });
  });

  it("keeps only the start of a container that holds the whole page", () => {
    const page = document.createElement("main");
    page.textContent = "word ".repeat(100_000);
    document.body.append(page);

    expect(elementFacts(page)).toMatchObject({
      textContent: "word ".repeat(200),
    });
  });
});
