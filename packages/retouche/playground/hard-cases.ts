import { element } from "./moving-content";

const FRAME = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40"><rect width="120" height="40" rx="8" fill="#e4e4e7"/><rect width="30" height="40" rx="8" fill="#f97316"><animate attributeName="x" values="0;90;0" dur="1.4s" repeatCount="indefinite"/></rect></svg>`;

class ShadowCounter extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    const count = document.createElement("strong");
    count.style.font = "700 32px system-ui";
    root.append(count);
    let value = 0;
    setInterval(() => {
      value += 1;
      count.textContent = String(value);
    }, 120);
  }
}

function ruleMover(): CSSStyleRule {
  const sheet = new CSSStyleSheet();
  sheet.insertRule(".rule-mover { transform: translateX(0px); }");
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  const [rule] = sheet.cssRules;
  if (!(rule instanceof CSSStyleRule)) {
    throw new TypeError("The rule is missing");
  }
  return rule;
}

export function startHardCases(isStill: () => boolean): void {
  customElements.define("shadow-counter", ShadowCounter);
  element("animated-image", HTMLImageElement).src =
    `data:image/svg+xml,${encodeURIComponent(FRAME)}`;
  const crowd = element("crowd", HTMLDivElement);
  crowd.innerHTML = Array.from(
    { length: 30 },
    (_, index) => `<div style="animation-delay: -${index * 33}ms"></div>`
  ).join("");
  const inline = element("inline-mover", HTMLDivElement);
  const parent = element("moving-parent", HTMLDivElement);
  const toggling = element("toggling", HTMLDivElement);
  const rule = ruleMover();
  setInterval(() => {
    toggling.classList.toggle("is-on");
  }, 1200);
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    if (isStill()) {
      return;
    }
    const sway = Math.sin(now / 400);
    inline.style.transform = `translateX(${120 + sway * 100}px)`;
    parent.style.transform = `translateY(${sway * 12}px)`;
    document.documentElement.style.setProperty(
      "--drift",
      `${120 + Math.cos(now / 400) * 100}px`
    );
    rule.style.transform = `translateX(${120 - sway * 100}px)`;
  };
  requestAnimationFrame(tick);
}
