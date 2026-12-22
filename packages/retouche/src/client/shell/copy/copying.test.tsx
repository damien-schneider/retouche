import "../../../instrument";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";

import {
  captureClipboard,
  clickOn,
  giveElementsSize,
  Page,
  startPicking,
} from "../../testing/layer-page";
import { COPY_FEEDBACK_MS, PromptButton } from "../prompt-button";

beforeAll(giveElementsSize);

beforeEach(() => {
  Reflect.deleteProperty(navigator, "clipboard");
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
});

// jsdom has no copy command: this one does what browsers do with it.
function serveCopyCommand() {
  let copied: string | null = null;
  const execCommand = () => {
    let written: string | null = null;
    const event = new Event("copy", { bubbles: true, cancelable: true });
    Object.assign(event, {
      clipboardData: {
        setData: (_type: string, text: string) => {
          written = text;
        },
      },
    });
    document.dispatchEvent(event);
    if (event.defaultPrevented) {
      copied = written;
    }
    return false;
  };
  Object.defineProperty(document, "execCommand", {
    configurable: true,
    value: execCommand,
  });
  onTestFinished(() => {
    Reflect.deleteProperty(document, "execCommand");
  });
  return { copied: () => copied };
}

function showPrompt(): HTMLElement {
  render(
    <PromptButton text="Fix the heading" title="Copy the prompt">
      Fix it
    </PromptButton>
  );
  return screen.getByRole("button", { name: /copy prompt/i });
}

function isCopied(): boolean {
  return screen.queryByRole("button", { name: /copied/i }) !== null;
}

function pass(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

const press = async (button: HTMLElement) => {
  await act(async () => {
    fireEvent.click(button);
    await Promise.resolve();
  });
};

describe("copying a prompt", () => {
  it("still copies on a plain http host, which has no clipboard API", async () => {
    const command = serveCopyCommand();
    const button = showPrompt();
    button.focus();

    await press(button);

    await expect(
      screen.findByRole("button", { name: /copied/i })
    ).resolves.toBe(button);
    expect(command.copied()).toBe("Fix the heading");
    expect(document.activeElement).toBe(button);
  });

  it("says so on the button when the browser refuses every way to copy", async () => {
    const button = showPrompt();

    await press(button);

    await expect(
      screen.findByRole("button", { name: /copy failed/i })
    ).resolves.toBe(button);
  });

  it("says Copied for its full time after a second press", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    captureClipboard();
    const button = showPrompt();

    await press(button);
    pass(COPY_FEEDBACK_MS - 100);
    await press(button);
    pass(COPY_FEEDBACK_MS - 100);
    expect(isCopied()).toBeTruthy();

    pass(100);
    expect(isCopied()).toBeFalsy();
  });
});

describe("copying an element while picking", () => {
  it("says the copy failed even when the refusal comes after Copied is gone", async () => {
    const answer = Promise.withResolvers<undefined>();
    const writeText = captureClipboard().mockReturnValue(answer.promise);
    const { layer, panel } = await startPicking(<Page />);
    clickOn(layer, screen.getByText("Pricing"));
    const card = within(panel).getByRole("form");
    vi.useFakeTimers({ shouldAdvanceTime: true });

    fireEvent.keyDown(within(card).getByRole("textbox"), { key: "Enter" });
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledOnce();
    });
    pass(COPY_FEEDBACK_MS);
    expect(within(panel).queryByText(/copied/i)).toBeNull();
    answer.reject(new DOMException("Document is not focused"));

    await expect(within(panel).findByText("Copy failed")).resolves.toBeTruthy();
  });
});
