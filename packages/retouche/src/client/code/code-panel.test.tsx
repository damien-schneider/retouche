import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";

import { ROUTE_BASE } from "../../protocol";
import type { SourceRequest } from "../route/dev-route";
import { serveDevRoute } from "../testing/layer-page";
import { network } from "../testing/network";
import { CodePanel, EDITOR_NAME } from "./code-panel";
import type { CodeMarks } from "./source-reading";

const marks: CodeMarks = { change: "removed", scope: "element", tokens: [] };

const request: SourceRequest = {
  column: 0,
  fileName: "/src/pricing.tsx",
  line: 1,
  mappedCode: null,
};

function open(source: SourceRequest) {
  render(<CodePanel editor="vscode" marks={marks} request={source} />);
}

afterEach(cleanup);

describe("the code of a file the dev server cannot read", () => {
  it("comes from the page's source maps, without a link to a file that may not be there", async () => {
    serveDevRoute({ refusedFile: "pricing" });
    open({ ...request, mappedCode: '<Text className="text-lg">Team</Text>' });

    await screen.findByTitle(/pricing\.tsx/);
    expect(screen.queryByRole("link", { name: EDITOR_NAME })).toBeNull();
  });
});

describe("the code while the dev server is stopped", () => {
  it("says what to do, and shows once the reader comes back to a running server", async () => {
    network.use(http.all(`${ROUTE_BASE}/*`, () => HttpResponse.error()));
    open(request);
    await screen.findByText(/dev server didn’t answer/);

    serveDevRoute();
    fireEvent.focus(window);

    await waitFor(() => {
      expect(screen.queryByText(/dev server didn’t answer/)).toBeNull();
    });
    await expect(
      screen.findByRole("link", { name: EDITOR_NAME })
    ).resolves.toBeTruthy();
  });
});
