import { act } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { VoiceMoment } from "../../../protocol";
import {
  denyMicrophone,
  listening,
} from "../../voice/session/testing/voice-browser";
import {
  hover,
  press,
  upgradeButton,
  wait,
} from "../../voice/session/testing/voice-page";
import { serveReceiver } from "../send/testing/fake-receiver";
import {
  live,
  openPage,
  putButtonOnScreen,
  record,
  reload,
  ROUTE,
  STAMP,
  stop,
  strayRequests,
} from "./testing/live-page";

const PRICE_STAMP = "0123456789ab.2";

/** Another element of the page, as its production build stamps it. */
function addToPage(markup: string): Element {
  const holder = document.createElement("div");
  holder.innerHTML = markup;
  document.body.append(holder);
  const [added] = holder.children;
  if (!added) {
    throw new Error("Nothing was added to the page");
  }
  return added;
}

async function write(element: Element, text: string): Promise<void> {
  await press(() => {
    live().actions.write(element, text);
  });
  await wait(2000);
}

/** What each request says, with the elements it is about. */
function requests(): { about: (VoiceMoment | undefined)[]; text: string }[] {
  const { session } = live();
  return (session?.passages ?? []).map(({ momentIds, text }) => ({
    about: momentIds.map((id) =>
      session?.moments.find((moment) => moment.id === id)
    ),
    text,
  }));
}

function stampsByRequest() {
  return requests().map(({ about, text }) => ({
    stamps: about.map((moment) => moment?.element.stamps),
    text,
  }));
}

describe("a request typed on a deployed page", () => {
  it("is kept in the browser with its element and a screenshot, and asks nothing of any server", async () => {
    await openPage();
    await write(upgradeButton(), "Make it blue");

    const { session, sessions } = live();
    expect(stampsByRequest()).toStrictEqual([
      { stamps: [[STAMP]], text: "Make it blue" },
    ]);
    expect(session?.endedAt).toStrictEqual(expect.any(Number));
    expect(sessions).toMatchObject([{ id: session?.id, itemCount: 1 }]);
    expect(live().phase).toBe("idle");
    expect(live().problem).toBeNull();
    expect(strayRequests()).toStrictEqual([]);
  });

  it("needs no microphone", async () => {
    denyMicrophone();
    await openPage();
    await write(upgradeButton(), "Make it blue");

    expect(live().session?.passages).toHaveLength(1);
    expect(live().sessions).toHaveLength(1);
  });

  it("reaches the app's route, with no component and no source path", async () => {
    const route = serveReceiver(location.origin + ROUTE);
    await openPage({ sendTo: ROUTE });
    await write(upgradeButton(), "Make it blue");

    const [sent] = route.sessions.values();
    expect(sent?.passages[0]?.text).toBe("Make it blue");
    expect(sent?.endedAt).toStrictEqual(expect.any(Number));
    expect(sent?.moments[0]?.element).toStrictEqual({
      ariaLabel: "Upgrade",
      placeholder: null,
      role: "button",
      stamps: [STAMP],
      tag: "button",
      textContent: "Upgrade",
    });
    expect(route.shots.size).toBe(0);
    expect(live().upload).toBe("sent");
    expect(strayRequests()).toStrictEqual([]);
  });
});

const NEVER = new AbortController().signal;

describe("the code of an element of a deployed page", () => {
  const PLACE = {
    code: "<button />",
    component: "Upgrade",
    isCut: false,
    line: 3,
    path: "src/upgrade.tsx",
  };

  it("comes from the app's route, with that of the nearest element around it", async () => {
    const route = serveReceiver(location.origin + ROUTE);
    route.places = { [PRICE_STAMP]: { ...PLACE, line: 9 }, [STAMP]: PLACE };
    await openPage({ sendTo: ROUTE });
    const section = addToPage(
      `<section data-rt="ffffffffffff.1"><div data-rt="${STAMP}"><b data-rt="${PRICE_STAMP}"></b></div></section>`
    );
    const [inner] = section.querySelectorAll("b");

    const { places } = await live().actions.readCode(inner ?? section, NEVER);

    expect(places).toStrictEqual([{ ...PLACE, line: 9 }, null]);
  });

  it("is asked of nobody without a route", async () => {
    await openPage();

    await expect(
      live().actions.readCode(upgradeButton(), NEVER)
    ).resolves.toStrictEqual({ places: null });
    expect(strayRequests()).toStrictEqual([]);
  });
});

describe("a request typed on a page with a route", () => {
  it("is not called sent before the route has it", async () => {
    const route = serveReceiver(location.origin + ROUTE);
    route.outage = "lost";
    await openPage({ sendTo: ROUTE });
    act(() => {
      live().actions.write(upgradeButton(), "Make it blue");
    });
    const atOnce = live().upload;
    await wait(500);

    expect(atOnce).toBe("sending");
    expect(live().upload).toBe("failed");
    expect(live().sessions).toHaveLength(1);
  });

  it("sends a screenshot of the element while it is on screen", async () => {
    const route = serveReceiver(location.origin + ROUTE);
    await openPage({ sendTo: ROUTE });
    putButtonOnScreen();
    await write(upgradeButton(), "Make it blue");

    const [sent] = route.sessions.values();
    expect(requests()[0]?.about[0]?.shotId).toStrictEqual(expect.any(String));
    expect(sent?.moments[0]?.shotId).toBe(sent?.moments[0]?.id);
    expect([...route.shots.keys()]).toStrictEqual([sent?.moments[0]?.id]);
  });
});

describe("a request typed about something private", () => {
  it("leaves out what is masked and what people typed", async () => {
    await openPage();
    await write(
      addToPage("<p data-retouche-mask>jane@example.com</p>"),
      "Too small"
    );
    const field = addToPage('<input value="4242 4242" aria-label="Card">');
    await write(field, "Wider");

    const stored = JSON.stringify(live().session);
    expect(stored).toContain("Too small");
    expect(stored).not.toContain("jane@example.com");
    expect(stored).not.toContain("4242");
  });
});

describe("several requests on one page", () => {
  it("keeps each with its own element", async () => {
    await openPage();
    const price = addToPage(`<p data-rt="${PRICE_STAMP}">$20</p>`);
    await press(() => {
      live().actions.write(upgradeButton(), "Make it blue");
      live().actions.write(price, "Show it per month");
      live().actions.write(upgradeButton(), "And larger");
    });
    await wait(2000);

    expect(stampsByRequest()).toStrictEqual([
      { stamps: [[STAMP]], text: "Make it blue" },
      { stamps: [[PRICE_STAMP]], text: "Show it per month" },
      { stamps: [[STAMP]], text: "And larger" },
    ]);
    expect(live().sessions).toHaveLength(1);
  });

  it("joins what was said before, and what is said after stays apart from it", async () => {
    await openPage();
    const price = addToPage(`<p data-rt="${PRICE_STAMP}">$20</p>`);
    await record("make it blue");
    await stop();
    const id = live().session?.id;

    await write(price, "Show it per month");
    await press(() => {
      live().actions.resume();
    });
    await hover(upgradeButton());
    listening().conclude("and larger");
    await wait(2000);
    await stop();

    expect(live().session?.id).toBe(id);
    expect(stampsByRequest()).toStrictEqual([
      { stamps: [[STAMP]], text: "make it blue" },
      { stamps: [[PRICE_STAMP]], text: "Show it per month" },
      { stamps: [[STAMP]], text: "and larger" },
    ]);
  });
});

describe("leaving after typing a request", () => {
  it("keeps it when the page goes before it was saved, and adds the next one to it", async () => {
    await openPage();
    await press(() => {
      live().actions.write(upgradeButton(), "Make it blue");
    });

    await reload();
    await wait(2000);
    await write(upgradeButton(), "And larger");

    expect(live().phase).toBe("idle");
    expect(live().session?.passages.map(({ text }) => text)).toStrictEqual([
      "Make it blue",
      "And larger",
    ]);
    expect(live().sessions).toHaveLength(1);
  });
});
