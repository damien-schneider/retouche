import "../../instrument";
import {
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import Layer from "../layer";
import { overlay } from "../testing/layer-page";

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});

describe("a config with several mistakes", () => {
  it("lists every one of them at once, each at its place in the config", async () => {
    render(
      <Layer
        config={{
          allow: [{ component: "Text" }],
          components: [],
          props: { fz: "font-sizes", style: "style" },
        }}
      />
    );
    const panel = await waitFor(overlay);

    fireEvent.click(within(panel).getByRole("button", { name: /config/i }));

    const issues = within(
      within(panel).getByRole("region", { name: "Config issues" })
    ).getAllByRole("listitem");
    expect(
      issues.map((issue) => issue.querySelector("code")?.textContent)
    ).toStrictEqual(["allow.0", "components", "props.fz", "props.style"]);
  });
});
