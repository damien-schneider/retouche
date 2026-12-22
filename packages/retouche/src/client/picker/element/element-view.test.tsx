import "../../../instrument";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { http } from "msw";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import {
  ENDPOINTS,
  REQUEST_HEADER,
  RETOUCHE_VERSION,
  ROUTE_BASE,
  STATUS_MARKER,
} from "../../../protocol";
import Layer from "../../layer";
import type { DevRouteState } from "../../route/use-dev-route";
import {
  codeStep,
  config,
  giveElementsSize,
  overlay,
  pickButton,
  pointAt,
  serveDevRoute,
  Text,
} from "../../testing/layer-page";
import { network } from "../../testing/network";
import { ElementView } from "./element-view";

const COMPONENT_STEP = /component/i;
const PAGE_PATH = /src\/pricing\.tsx/;
const TEXT_PATH = /src\/ui\/text\.tsx/;
const NO_COMPONENTS: readonly string[] = [];
const PAIR_PORT = 41_234;
const READY: DevRouteState = {
  kind: "ready",
  status: {
    agents: [],
    catalog: [],
    editor: "vscode",
    follow: null,
    isListing: false,
    marker: STATUS_MARKER,
    transcribers: [],
    version: RETOUCHE_VERSION,
  },
};

beforeAll(() => {
  giveElementsSize();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Hero() {
  return <h1>Welcome</h1>;
}

function Landing() {
  return (
    <>
      <Hero />
      <Text>Pricing</Text>
      <Layer config={config} />
    </>
  );
}

function inspect(panel: HTMLElement, element: Element): void {
  pointAt(element);
  fireEvent.click(pickButton(panel));
  const layer = within(panel).getByRole("application", { name: /pick/i });
  fireEvent.pointerMove(layer, { clientX: 10, clientY: 10 });
  fireEvent.click(layer, { clientX: 10, clientY: 10, shiftKey: true });
}

// The route answers a page that has yet to pair at once: only its real status can take long.
function holdStatusCheck(): void {
  const unanswered = Promise.withResolvers<Response>();
  network.use(
    http.get(`${ROUTE_BASE}${ENDPOINTS.status}`, async ({ request }) =>
      request.headers.get(REQUEST_HEADER) === "unpaired"
        ? Response.json({ error: "Unpaired.", pair: PAIR_PORT })
        : await unanswered.promise
    ),
    http.get(`http://127.0.0.1:${PAIR_PORT}/`, () =>
      Response.json({ token: "token" })
    )
  );
}

describe("the code of an element inspected in the panel", () => {
  it("shows where it is written while the dev server is still being checked", async () => {
    serveDevRoute({ textPath: "src/ui/text.tsx" });
    holdStatusCheck();
    render(<Landing />);
    const panel = await waitFor(overlay);

    inspect(panel, screen.getByRole("heading", { name: "Welcome" }));

    await expect(
      within(codeStep(panel, COMPONENT_STEP)).findByTitle(PAGE_PATH)
    ).resolves.toBeTruthy();
  });

  it("never shows the previous element's code while the next one is located", async () => {
    serveDevRoute({ textPath: "src/ui/text.tsx" });
    render(<Hero />);
    render(<Text>Pricing</Text>);
    const pricing = screen.getByText("Pricing");
    const view = render(
      <ElementView
        components={NO_COMPONENTS}
        element={screen.getByRole("heading", { name: "Welcome" })}
        route={READY}
      />
    );
    const steps = view.container;
    await within(codeStep(steps, COMPONENT_STEP)).findByTitle(PAGE_PATH);

    view.rerender(
      <ElementView components={NO_COMPONENTS} element={pricing} route={READY} />
    );

    expect(
      within(codeStep(steps, COMPONENT_STEP)).queryByTitle(PAGE_PATH)
    ).toBeNull();
    await expect(
      within(codeStep(steps, COMPONENT_STEP)).findByTitle(TEXT_PATH)
    ).resolves.toBeTruthy();
  });
});

const CORNER_PLACES = new Map([
  ["card", new DOMRect(0, 0, 300, 200)],
  ["swatch", new DOMRect(12, 12, 80, 32)],
]);

function roundedBy(radius: number, backgroundColor: string) {
  return {
    backgroundColor,
    borderBottomLeftRadius: `${radius}px`,
    borderBottomRightRadius: `${radius}px`,
    borderTopLeftRadius: `${radius}px`,
    borderTopRightRadius: `${radius}px`,
  };
}

describe("an element without text inspected for its corner", () => {
  it("shows its corner without saying it has no typography", () => {
    serveDevRoute();
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function placed(this: Element) {
        const place = this instanceof HTMLElement ? this.dataset.place : "";
        return CORNER_PLACES.get(place ?? "") ?? new DOMRect();
      }
    );
    render(
      <section data-place="card" style={roundedBy(14, "white")}>
        <div
          data-place="swatch"
          data-testid="swatch"
          style={roundedBy(10, "rgb(240, 240, 240)")}
        />
      </section>
    );

    render(
      <ElementView
        components={NO_COMPONENTS}
        element={screen.getByTestId("swatch")}
        route={READY}
      />
    );

    expect(screen.getByRole("region", { name: /corner/i })).toBeTruthy();
    expect(screen.queryByText(/renders no text/)).toBeNull();
  });
});
