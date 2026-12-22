import { configure } from "@testing-library/dom";
import React from "react";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { z } from "zod";

import { listenOnThePage, network } from "./network";
import { stubSystemTheme } from "./system-theme";

const REACT_INTERNALS =
  "__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE";

const ownerStackBudgetSchema = z.object({
  recentlyCreatedOwnerStacks: z.number(),
});

type OwnerStackBudget = z.infer<typeof ownerStackBudgetSchema>;

function holdsOwnerStackBudget(value: unknown): value is OwnerStackBudget {
  return ownerStackBudgetSchema.safeParse(value).success;
}

function giveEachTestAFreshPageLoad() {
  const internals: unknown =
    REACT_INTERNALS in React ? React[REACT_INTERNALS] : undefined;
  if (!holdsOwnerStackBudget(internals)) {
    throw new Error(
      "React no longer exposes recentlyCreatedOwnerStacks: tests would share one budget of recorded call sites"
    );
  }
  internals.recentlyCreatedOwnerStacks = 0;
}

function showModal(this: HTMLDialogElement): void {
  this.open = true;
}

function closeDialog(this: HTMLDialogElement): void {
  if (this.open) {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  }
}

if (
  "HTMLDialogElement" in globalThis &&
  !("showModal" in HTMLDialogElement.prototype)
) {
  Object.assign(HTMLDialogElement.prototype, { close: closeDialog, showModal });
}

// jsdom paints nothing, so nothing covers anything until a test says so.
if ("Document" in globalThis && !("elementsFromPoint" in Document.prototype)) {
  Object.assign(Document.prototype, { elementsFromPoint: () => [] });
}

// From the DOM library: the React one loads React DOM before the overlay can hook into it.
// A slow machine still finds what a fast one does; a passing test never waits this long.
configure({ asyncUtilTimeout: 5000 });

beforeAll(() => {
  listenOnThePage();
});

afterEach(() => {
  network.resetHandlers();
});

afterAll(() => {
  network.close();
});

beforeEach(() => {
  stubSystemTheme("light");
  giveEachTestAFreshPageLoad();
  // bippy shadows the window's hasOwnProperty, which css-tree calls bare inside jsdom's selector engine.
  Reflect.deleteProperty(globalThis, "hasOwnProperty");
});
