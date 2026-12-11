import { Popover } from "@base-ui/react/popover";
import {
  type ReactNode,
  type RefCallback,
  type RefObject,
  use,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { ChevronDownIcon, SparkIcon, WaveIcon } from "../../../../shell/icons";
import { PopupContainer } from "../../../../shell/portal/overlay-root";
import { FollowSection } from "../../../follow/follow-tray";
import {
  needsLanguage,
  PHASE_TRAITS,
  PROBLEM_CHOICES,
  type ProblemChoice,
  type Voice,
} from "../../../voice";
import { AgentChoice, AGENT_NAME } from "../../settings/agent/agent-choice";
import {
  LISTENING_GROUP_NAME,
  ListeningOptions,
  listeningLabel,
} from "../../settings/hearing-choice";
import { LanguageSelect } from "../../settings/language-select";
import { closesOnPressAway, movesFocusIn } from "../../tray-dismiss";

const TRAY_IDS = ["listening", "writer"] as const;

export type TrayId = (typeof TRAY_IDS)[number];

const TRAY_NAMES: Record<TrayId, string> = {
  listening: LISTENING_GROUP_NAME,
  writer: AGENT_NAME,
};

const TRAY_ICONS: Record<TrayId, ReactNode> = {
  listening: <WaveIcon />,
  writer: <SparkIcon />,
};

const CHOICE_TRAYS: Record<ProblemChoice, TrayId> = {
  hearing: "listening",
  language: "listening",
};

const TRAY_EDGE_MARGIN = 8;
const STAYS_ON_DOCK = { align: "none", side: "none" } as const;

interface TrayState {
  isOpen: boolean;
  tray: TrayId;
}

// While it hears, the listening tray can only change the language, which a transcriber does not take.
function listeningOffer(voice: Voice): "language" | "options" | null {
  const { phase, preferences } = voice;
  if (!PHASE_TRAITS[phase].isUnderway || phase === "paused") {
    return "options";
  }
  return needsLanguage(preferences.hearing) ? "language" : null;
}

// Written by needs an agent to pick or a way for one to follow, and holds its place until the route says which.
export function isOffered(tray: TrayId, voice: Voice): boolean {
  const { agents, follow, isChecking } = voice;
  return tray === "listening"
    ? listeningOffer(voice) !== null
    : isChecking || agents !== null || follow !== null;
}

export interface Trays {
  close: () => void;
  ids: Record<TrayId, string>;
  isOpen: boolean;
  show: (tray: TrayId) => void;
  tray: TrayId;
}

export function useTrays(voice: Voice): Trays {
  const [state, setState] = useState<TrayState>({
    isOpen: false,
    tray: "listening",
  });
  const base = useId();
  const isHidden = state.isOpen && !isOffered(state.tray, voice);
  if (isHidden) {
    setState({ ...state, isOpen: false });
  }
  return {
    close: () => {
      setState((current) => ({ ...current, isOpen: false }));
    },
    ids: {
      listening: `${base}listening`,
      writer: `${base}writer`,
    },
    isOpen: state.isOpen && !isHidden,
    show: (tray) => {
      setState({ isOpen: true, tray });
    },
    tray: state.tray,
  };
}

export function useRemedyTray(trays: Trays, voice: Voice): void {
  const { phase, problem } = voice;
  const [seen, setSeen] = useState({ phase, problem });
  if (seen.phase === phase && seen.problem === problem) {
    return;
  }
  setSeen({ phase, problem });
  const choice = problem === null ? undefined : PROBLEM_CHOICES[problem];
  const hasRecordingHalted =
    PHASE_TRAITS[seen.phase].isUnderway &&
    (phase === "idle" || phase === "paused");
  if (!hasRecordingHalted || choice === undefined) {
    return;
  }
  trays.show(CHOICE_TRAYS[choice]);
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

function writerLabel(voice: Voice): string {
  const { agents, preferences } = voice;
  const chosen = agents?.find(({ id }) => id === preferences.agent);
  return chosen?.name ?? "No agent";
}

function TrayBody({ tray, voice }: { tray: TrayId; voice: Voice }) {
  const { agents, follow } = voice;
  if (tray === "writer") {
    return (
      <>
        {agents !== null && <AgentChoice agents={agents} voice={voice} />}
        {follow !== null && <FollowSection setup={follow} voice={voice} />}
      </>
    );
  }
  return listeningOffer(voice) === "language" ? (
    <LanguageSelect voice={voice} />
  ) : (
    <ListeningOptions voice={voice} />
  );
}

// Shows the tray's current choice. Until the route answers, it holds its place under its tray's name.
export function TrayButton({
  id,
  trays,
  voice,
}: {
  id: TrayId;
  trays: Trays;
  voice: Voice;
}) {
  const { isChecking } = voice;
  const name = TRAY_NAMES[id];
  const label = id === "listening" ? listeningLabel(voice) : writerLabel(voice);
  return (
    <Popover.Trigger
      aria-busy={isChecking}
      aria-label={isChecking ? name : `${name}: ${label}`}
      className="dt-voice-picker"
      disabled={isChecking}
      id={trays.ids[id]}
      title={name}
      type="button"
    >
      {TRAY_ICONS[id]}
      <span
        className={`dt-voice-picker-label${isChecking ? " dt-voice-shimmer" : ""}`}
      >
        {isChecking ? name : label}
      </span>
      <ChevronDownIcon />
    </Popover.Trigger>
  );
}

function ComposerTray({
  anchor,
  measures,
  trays,
  voice,
}: {
  anchor: RefObject<HTMLDivElement | null>;
  measures: RefCallback<HTMLDivElement>;
  trays: Trays;
  voice: Voice;
}) {
  const container = use(PopupContainer);
  return (
    <Popover.Portal container={container}>
      <Popover.Positioner
        anchor={anchor}
        className="dt-voice-dock-reach"
        collisionAvoidance={STAYS_ON_DOCK}
        collisionPadding={TRAY_EDGE_MARGIN}
        ref={measures}
        side="top"
      >
        <Popover.Popup
          aria-label={TRAY_NAMES[trays.tray]}
          className="dt-voice-tray dt-voice-dock-tray"
          initialFocus={movesFocusIn}
          ref={closesOnPressAway({ anchor, layer: container, tray: trays })}
        >
          <TrayBody tray={trays.tray} voice={voice} />
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  );
}

// The dock's top edge, notch and orb rise by the open tray's height, so the tray fills the dock up to its top edge.
function useDockRise(
  anchor: RefObject<HTMLDivElement | null>,
  isOpen: boolean
): RefCallback<HTMLDivElement> {
  const [trayHeight, setTrayHeight] = useState(0);
  const rise = isOpen ? trayHeight : 0;
  useLayoutEffect(() => {
    anchor.current?.style.setProperty("--dock-rise", `${rise}px`);
  }, [anchor, rise]);
  return (positioner) => {
    if (!positioner || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(() => {
      setTrayHeight(positioner.offsetHeight);
    });
    observer.observe(positioner);
    return () => {
      observer.disconnect();
    };
  };
}

export function ComposerTrays({
  children,
  trays,
  voice,
}: {
  children: ReactNode;
  trays: Trays;
  voice: Voice;
}) {
  const anchor = useRef<HTMLDivElement>(null);
  const measures = useDockRise(anchor, trays.isOpen);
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
      <ComposerTray
        anchor={anchor}
        measures={measures}
        trays={trays}
        voice={voice}
      />
    </Popover.Root>
  );
}
