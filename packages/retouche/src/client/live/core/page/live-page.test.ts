import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { pagePhraseBook } from "../../../voice/record/speech/page-phrases";
import { fakeVoiceBrowser } from "../../../voice/session/testing/voice-browser";
import { LIVE_PAGE } from "./live-page";

const SECRET = "hunter2";

const [BUTTON, CARD, LIST, PAGE, SHELL, ROOT] = [
  "aaaaaaaaaaaa",
  "bbbbbbbbbbbb",
  "cccccccccccc",
  "dddddddddddd",
  "eeeeeeeeeeee",
  "ffffffffffff",
];

function show(html: string): void {
  document.body.innerHTML = html;
}

function found(selector: string, root: ParentNode = document): Element {
  const element = root.querySelector(selector);
  if (!element) {
    throw new Error(`Nothing matches ${selector}`);
  }
  return element;
}

beforeEach(() => {
  fakeVoiceBrowser();
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  history.replaceState(null, "", "/");
});

describe("the stamps of an element", () => {
  it("are its own, then the nearest of each other file, five at most", () => {
    show(`<main data-rt="${ROOT}.0"><div data-rt="${SHELL}.1">
      <div data-rt="${PAGE}.2"><ul data-rt="${LIST}.3"><li data-rt="${LIST}.4">
      <div data-rt="${CARD}.5"><p data-rt="${BUTTON}.6">
      <button data-rt="${BUTTON}.7"><b data-rt="${BUTTON}.8">Go</b></button>
      </p></div></li></ul></div></div></main>`);

    expect(LIVE_PAGE.facts(found("b")).stamps).toStrictEqual([
      `${BUTTON}.8`,
      `${CARD}.5`,
      `${LIST}.4`,
      `${PAGE}.2`,
      `${SHELL}.1`,
    ]);
  });

  it("start with nothing for an element a library drew", () => {
    show(`<div data-rt="${CARD}.1"><p>Hi</p></div>`);

    expect(LIVE_PAGE.facts(found("p")).stamps).toStrictEqual([
      null,
      `${CARD}.1`,
    ]);
  });

  it("are none on a site built without them", () => {
    show("<div><p>Hi</p></div>");

    expect(LIVE_PAGE.facts(found("p")).stamps).toStrictEqual([]);
  });

  it("leave out what is no stamp", () => {
    show(`<div data-rt="${CARD}.1"><p data-rt="../../etc/passwd">Hi</p></div>`);

    expect(LIVE_PAGE.facts(found("p")).stamps).toStrictEqual([
      null,
      `${CARD}.1`,
    ]);
  });

  it("go on outside a shadow root", () => {
    show(`<div data-rt="${CARD}.1"><x-chip></x-chip></div>`);
    const root = found("x-chip").attachShadow({ mode: "open" });
    root.innerHTML = `<button>Go</button>`;

    expect(LIVE_PAGE.facts(found("button", root)).stamps).toStrictEqual([
      null,
      `${CARD}.1`,
    ]);
  });
});

const SECRET_PLACES = [
  ["a password", `<input type="password" value="${SECRET}">`],
  ["a text field", `<input value="${SECRET}" aria-label="${SECRET}">`],
  ["a textarea", `<textarea>${SECRET}</textarea>`],
  ["a choice", `<select><option selected>${SECRET}</option></select>`],
  ["an editor", `<div contenteditable="true">${SECRET}</div>`],
  ["a part of an editor", `<div contenteditable><p>${SECRET}</p></div>`],
  ["a masked block", `<p data-retouche-mask title="x">${SECRET}</p>`],
  [
    "a field in a masked block",
    `<div data-retouche-mask><input aria-label="${SECRET}" placeholder="${SECRET}"></div>`,
  ],
] satisfies [string, string][];

describe("what a recording reads from the page", () => {
  it.each(SECRET_PLACES)("never holds what is in %s", (_name, html) => {
    show(`<section aria-label="Account"><h2>Account</h2>${html}</section>`);
    const elements = document.querySelectorAll("body, body *");

    const facts = [...elements].map((element) => LIVE_PAGE.facts(element));

    expect(JSON.stringify(facts)).not.toContain(SECRET);
    expect(JSON.stringify(facts)).toContain("Account");
  });

  it("never holds a secret in a shadow root under a masked element", () => {
    show(`<x-card data-retouche-mask></x-card>`);
    const root = found("x-card").attachShadow({ mode: "open" });
    root.innerHTML = `<p>${SECRET}</p>`;

    expect(LIVE_PAGE.facts(found("p", root))).toMatchObject({
      tag: "p",
      textContent: "",
    });
  });

  it("still names a field by its label and its placeholder", () => {
    show(`<input aria-label="Email" placeholder="you@company.com" value="x">`);

    expect(LIVE_PAGE.facts(found("input"))).toMatchObject({
      ariaLabel: "Email",
      component: null,
      placeholder: "you@company.com",
      tag: "input",
      textContent: "",
    });
  });

  it("offers no secret to speech recognition", () => {
    show(`<button aria-label="Plan">Upgrade</button>
      <button data-retouche-mask>${SECRET}</button>
      <div contenteditable role="button">${SECRET}</div>`);

    const phrases = pagePhraseBook(LIVE_PAGE, () => []).read();

    expect(phrases).toStrictEqual(["Plan"]);
  });

  it("keeps the path of the address, never its query or hash", () => {
    history.replaceState(null, "", `/invoices/42?token=${SECRET}#${SECRET}`);

    expect(LIVE_PAGE.address()).toBe("/invoices/42");
  });
});
