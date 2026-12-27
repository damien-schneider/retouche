import { Popover } from "@base-ui/react/popover";
import {
  type ReactNode,
  type RefObject,
  use,
  useId,
  useRef,
  useState,
} from "react";

import { ChevronDownIcon } from "../../../../shell/icons";
import { PopupContainer } from "../../../../shell/portal/overlay-root";
import {
  PHASE_TRAITS,
  PROBLEM_CHOICES,
  type ProblemChoice,
  type Recorder,
} from "../../../voice";
import { closesOnPressAway, movesFocusIn } from "../../tray-dismiss";

const TRAY_IDS = ["listening", "agent"] as const;

type TrayId = (typeof TRAY_IDS)[number];

/** What a tray shows, and what its button says of it. */
export interface TrayView {
  body: ReactNode;
  /** The problems a choice in this tray can solve. */
  fixes: readonly ProblemChoice[];
  icon: ReactNode;
  /** What it offers is not known yet: it holds its place under its name. */
  isBusy: boolean;
  isOffered: boolean;
  label: string;
  name: string;
}

export type TrayViews = Record<TrayId, TrayView>;

const TRAY_EDGE_MARGIN = 8;
const STAYS_ON_DOCK = { align: "none", side: "none" } as const;

interface TrayState {
  isOpen: boolean;
  tray: TrayId;
}

export interface Trays {
  close: () => void;
  ids: Record<TrayId, string>;
  isOpen: boolean;
  show: (tray: TrayId) => void;
  tray: TrayId;
}

export function useTrays(views: TrayViews): Trays {
  const [state, setState] = useState<TrayState>({
    isOpen: false,
    tray: "listening",
  });
  const base = useId();
  const isHidden = state.isOpen && !views[state.tray].isOffered;
  if (isHidden) {
    setState({ ...state, isOpen: false });
  }
  return {
    close: () => {
      setState((current) => ({ ...current, isOpen: false }));
    },
    ids: { agent: `${base}agent`, listening: `${base}listening` },
    isOpen: state.isOpen && !isHidden,
    show: (tray) => {
      setState({ isOpen: true, tray });
    },
    tray: state.tray,
  };
}

function remedyTray(
  views: TrayViews,
  problem: Recorder["problem"]
): TrayId | undefined {
  const choice = problem === null ? undefined : PROBLEM_CHOICES[problem];
  return choice === undefined
    ? undefined
    : TRAY_IDS.find((id) => views[id].fixes.includes(choice));
}

export function useRemedyTray(
  trays: Trays,
  views: TrayViews,
  { phase, problem }: Pick<Recorder, "phase" | "problem">
): void {
  const [seen, setSeen] = useState({ phase, problem });
  if (seen.phase === phase && seen.problem === problem) {
    return;
  }
  setSeen({ phase, problem });
  const remedy = remedyTray(views, problem);
  const hasRecordingHalted =
    PHASE_TRAITS[seen.phase].isUnderway &&
    (phase === "idle" || phase === "paused");
  if (hasRecordingHalted && remedy !== undefined) {
    trays.show(remedy);
  }
}

function followsTrigger(trays: Trays) {
  return (isOpen: boolean, { trigger }: Popover.Root.ChangeEventDetails) => {
    const tray = TRAY_IDS.find((id) => trays.ids[id] === trigger?.id);
    if (isOpen && tray !== undefined) {
      trays.show(tray);
      return;
    }
    trays.close();
  };
}

// Shows the tray's current choice. Its payload names its tray: a new payload makes the open sheet measure the next tray and glide to its height.
export function TrayButton({
  id,
  trays,
  view: { icon, isBusy, label, name },
}: {
  id: TrayId;
  trays: Trays;
  view: TrayView;
}) {
  return (
    <Popover.Trigger
      aria-busy={isBusy}
      aria-label={isBusy ? name : `${name}: ${label}`}
      className="dt-voice-picker"
      disabled={isBusy}
      id={trays.ids[id]}
      payload={id}
      title={name}
      type="button"
    >
      {icon}
      <span
        className={`dt-voice-picker-label${isBusy ? " dt-voice-shimmer" : ""}`}
      >
        {isBusy ? name : label}
      </span>
      <ChevronDownIcon />
    </Popover.Trigger>
  );
}

// The tray mounts in the composer row, before the dock and orb, so they can follow its top in CSS: an anchor must come first.
function ComposerTray({
  anchor,
  host,
  trays,
  views,
}: {
  anchor: RefObject<HTMLDivElement | null>;
  host: HTMLElement | null;
  trays: Trays;
  views: TrayViews;
}) {
  const container = use(PopupContainer);
  const { body, name } = views[trays.tray];
  return (
    <Popover.Portal container={host}>
      <Popover.Positioner
        anchor={anchor}
        className="dt-voice-dock-reach"
        collisionAvoidance={STAYS_ON_DOCK}
        collisionPadding={TRAY_EDGE_MARGIN}
        side="top"
      >
        <Popover.Popup
          aria-label={name}
          className="dt-voice-dock-sheet"
          initialFocus={movesFocusIn}
          ref={closesOnPressAway({ anchor, layer: container, tray: trays })}
        >
          <Popover.Viewport className="dt-voice-tray dt-voice-dock-tray">
            {body}
          </Popover.Viewport>
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  );
}

export function ComposerTrays({
  children,
  host,
  trays,
  views,
}: {
  children: ReactNode;
  host: HTMLElement | null;
  trays: Trays;
  views: TrayViews;
}) {
  const anchor = useRef<HTMLDivElement>(null);
  return (
    <Popover.Root
      onOpenChange={followsTrigger(trays)}
      open={trays.isOpen}
      triggerId={trays.ids[trays.tray]}
    >
      <div
        className="dt-voice-composer-controls"
        data-tray-open={trays.isOpen}
        ref={anchor}
      >
        {children}
      </div>
      <ComposerTray anchor={anchor} host={host} trays={trays} views={views} />
    </Popover.Root>
  );
}
