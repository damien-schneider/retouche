import { Popover } from "@base-ui/react/popover";
import {
  type ReactNode,
  type RefCallback,
  type RefObject,
  use,
  useId,
  useRef,
  useState,
} from "react";

import {
  ChevronDownIcon,
  SlidersIcon,
  SparkIcon,
  WaveIcon,
} from "../../../../shell/icons";
import { PopupContainer } from "../../../../shell/portal/overlay-root";
import {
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
import { VoiceOptions } from "../../settings/voice-options";

export const SETTINGS_NAME = "Settings";

const TRAY_IDS = ["listening", "settings", "writer"] as const;

export type TrayId = (typeof TRAY_IDS)[number];

const TRAY_NAMES: Record<TrayId, string> = {
  listening: LISTENING_GROUP_NAME,
  settings: SETTINGS_NAME,
  writer: AGENT_NAME,
};

const TRAY_ICONS: Record<Exclude<TrayId, "settings">, ReactNode> = {
  listening: <WaveIcon />,
  writer: <SparkIcon />,
};

const CHOICE_TRAYS: Record<ProblemChoice, TrayId> = {
  hearing: "listening",
  language: "settings",
};

const TRAY_GAP = 8;
const TRAY_EDGE_MARGIN = 8;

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

export function useTrays(isLive: boolean): Trays {
  const [state, setState] = useState<TrayState>({
    isOpen: false,
    tray: "settings",
  });
  const base = useId();
  const isHidden = isLive && state.isOpen && state.tray !== "settings";
  if (isHidden) {
    setState({ ...state, isOpen: false });
  }
  return {
    close: () => {
      setState((current) => ({ ...current, isOpen: false }));
    },
    ids: {
      listening: `${base}listening`,
      settings: `${base}settings`,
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
  trays.show(phase === "paused" ? "settings" : CHOICE_TRAYS[choice]);
}

export function closesOnEscape(trays: Trays): RefCallback<HTMLElement> {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !trays.isOpen) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    trays.close();
  };
  return (node) => {
    if (!node) {
      return;
    }
    node.addEventListener("keydown", onKeyDown);
    return () => {
      node.removeEventListener("keydown", onKeyDown);
    };
  };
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

export function SettingsButton({ trays }: { trays: Trays }) {
  return (
    <Popover.Trigger
      aria-label={SETTINGS_NAME}
      className="icon-btn"
      id={trays.ids.settings}
      title={SETTINGS_NAME}
      type="button"
    >
      <SlidersIcon />
    </Popover.Trigger>
  );
}

function TrayBody({
  onPicked,
  tray,
  voice,
}: {
  onPicked: () => void;
  tray: TrayId;
  voice: Voice;
}) {
  if (tray === "listening") {
    return <ListeningOptions onPicked={onPicked} voice={voice} />;
  }
  if (tray === "settings") {
    return (
      <div>
        <VoiceOptions voice={voice} />
      </div>
    );
  }
  return (
    voice.agents !== null && <AgentChoice agents={voice.agents} voice={voice} />
  );
}

export function TrayButton({
  id,
  trays,
  voice,
}: {
  id: Exclude<TrayId, "settings">;
  trays: Trays;
  voice: Voice;
}) {
  const isListening = id === "listening";
  const label = isListening ? listeningLabel(voice) : writerLabel(voice);
  return (
    <Popover.Trigger
      aria-label={`${TRAY_NAMES[id]}: ${label}`}
      className="dt-voice-picker"
      data-side={isListening ? "start" : "end"}
      id={trays.ids[id]}
      title={TRAY_NAMES[id]}
      type="button"
    >
      {TRAY_ICONS[id]}
      <span className="dt-voice-picker-label">{label}</span>
      <ChevronDownIcon />
    </Popover.Trigger>
  );
}

function movesFocusIn(openType: string): boolean {
  return openType !== "mouse";
}

interface PressAway {
  anchor: RefObject<HTMLElement | null>;
  layer: HTMLElement | null | undefined;
  trays: Trays;
}

function closesOnPressAway({
  anchor,
  layer,
  trays,
}: PressAway): RefCallback<HTMLElement> {
  return (popup) => {
    if (!popup) {
      return;
    }
    const onPointerDown = (event: Event) => {
      const [target] = event.composedPath();
      const isInside =
        target instanceof Node &&
        [popup, layer, anchor.current].some(
          (area) => area?.contains(target) === true
        );
      if (!isInside) {
        trays.close();
      }
    };
    const root = popup.getRootNode();
    root.addEventListener("pointerdown", onPointerDown);
    return () => {
      root.removeEventListener("pointerdown", onPointerDown);
    };
  };
}

function ComposerTray({
  anchor,
  trays,
  voice,
}: {
  anchor: RefObject<HTMLDivElement | null>;
  trays: Trays;
  voice: Voice;
}) {
  const container = use(PopupContainer);
  return (
    <Popover.Portal container={container}>
      <Popover.Positioner
        anchor={anchor}
        collisionPadding={TRAY_EDGE_MARGIN}
        side="top"
        sideOffset={TRAY_GAP}
      >
        <Popover.Popup
          aria-label={TRAY_NAMES[trays.tray]}
          className="dt-voice-tray"
          initialFocus={movesFocusIn}
          ref={closesOnPressAway({ anchor, layer: container, trays })}
        >
          <TrayBody onPicked={trays.close} tray={trays.tray} voice={voice} />
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  );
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
  return (
    <Popover.Root
      onOpenChange={followsTrigger(trays)}
      open={trays.isOpen}
      triggerId={trays.ids[trays.tray]}
    >
      <div className="dt-voice-composer-controls" ref={anchor}>
        {children}
      </div>
      <ComposerTray anchor={anchor} trays={trays} voice={voice} />
    </Popover.Root>
  );
}
