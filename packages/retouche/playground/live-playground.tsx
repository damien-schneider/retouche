import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";

import { LiveOverlay } from "../src/client/live/view/live-overlay";
import { RetoucheLive } from "../src/live/retouche-live";
import {
  fakeActions,
  type LiveState,
  liveValues,
  STATES_BY_NAME,
} from "./live-states";

// `live.html` shows the real component; `live.html?state=recorded` a still of that state.
function FakeLive({ state }: { state: LiveState }) {
  const [values, setValues] = useState(() => liveValues(state));
  return (
    <LiveOverlay
      hasNotes
      isSentToSite={state.isSentToSite === true}
      live={{ ...values, actions: fakeActions(setValues) }}
    />
  );
}

function shownState(): LiveState | undefined {
  const name = new URLSearchParams(window.location.search).get("state");
  return name === null ? undefined : STATES_BY_NAME.get(name);
}

function StateLinks() {
  return (
    <>
      <a href="?">Real</a>
      {[...STATES_BY_NAME.keys()].map((name) => (
        <a href={`?state=${name}`} key={name}>
          {name}
        </a>
      ))}
    </>
  );
}

function placeFor(id: string): HTMLElement {
  const place = document.querySelector<HTMLElement>(`#${id}`);
  if (place === null) {
    throw new TypeError(`live.html has no #${id}`);
  }
  return place;
}

const state = shownState();

createRoot(placeFor("states")).render(<StateLinks />);
createRoot(placeFor("live")).render(
  <StrictMode>
    {state === undefined ? (
      <RetoucheLive notes when />
    ) : (
      <FakeLive state={state} />
    )}
  </StrictMode>
);
