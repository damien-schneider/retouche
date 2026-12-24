import { fireEvent, within } from "@testing-library/react";

import { clickOn } from "../../../testing/layer-page";
import { openPanel, showLive } from "./fake-live";

type FirstState = Parameters<typeof showLive>[0];

export const NOTES_PAGE =
  '<main><button class="text-sm">Subscribe</button><p>$20 a month</p></main>';

export function onPage(selector: string): Element {
  const element = document.querySelector(`main ${selector}`);
  if (element === null) {
    throw new Error(`The page has no ${selector}`);
  }
  return element;
}

/** The overlay with notes on, its panel open. */
export function showNotes(
  first: FirstState = {},
  options: { isSentToSite?: boolean } = {}
) {
  const shown = showLive(first, { hasNotes: true, ...options });
  const panel = openPanel(shown);
  const { overlay } = shown;
  const button = (name: string) =>
    within(overlay).queryByRole("button", { name });
  const press = (name: string) => {
    fireEvent.click(within(overlay).getByRole("button", { name }));
  };
  const layer = () => within(overlay).queryByRole("application");
  const field = () => within(overlay).queryByRole("textbox", { name: "Note" });
  return {
    ...shown,
    button,
    field,
    layer,
    panel,
    pick: (selector: string) => {
      const over = layer();
      if (over === null) {
        throw new Error("Nothing is being picked");
      }
      clickOn(over, onPage(selector));
    },
    press,
    pressKey: (key: string) =>
      fireEvent.keyDown(field() ?? document.body, { key }),
    type: (text: string) => {
      fireEvent.change(within(overlay).getByRole("textbox", { name: "Note" }), {
        target: { value: text },
      });
    },
  };
}
