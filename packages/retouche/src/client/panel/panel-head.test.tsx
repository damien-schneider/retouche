import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { type Crumb, PanelHead } from "./panel-head";

afterEach(cleanup);

const BACK = "Back somewhere";

function crumb(back: Crumb["back"]): Crumb {
  return {
    back,
    isError: false,
    stepper: null,
    tab: "review",
    title: "Place",
    tools: null,
  };
}

function head(back: Crumb["back"]) {
  return (
    <PanelHead
      crumb={crumb(back)}
      onClose={vi.fn<() => void>()}
      start={null}
      tools={null}
    />
  );
}

describe("the panel's back button", () => {
  it("leaves the keyboard on the title when going back removes it", () => {
    const onBack = vi.fn<() => void>();
    const { rerender } = render(head({ name: BACK, onBack }));
    const back = screen.getByRole("button", { name: BACK });
    back.focus();
    fireEvent.click(back);

    rerender(head(null));

    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Place" })
    );
  });

  it("never takes the keyboard when the panel first shows", () => {
    render(head(null));

    expect(document.activeElement).toBe(document.body);
  });
});
