import {
  type ReactNode,
  type RefCallback,
  type RefObject,
  useRef,
  useState,
} from "react";

import { presence } from "../../../../motion/presence";
import { ChevronDownIcon, SparkIcon, WaveIcon } from "../../../../shell/icons";
import type { Voice } from "../../../voice";
import { AgentChoice, AGENT_NAME } from "../../settings/agent/agent-choice";
import {
  isListeningAsked,
  LISTENING_GROUP_NAME,
  ListeningOptions,
  listeningLabel,
} from "../../settings/hearing-choice";

export type TrayId = "listening" | "writer";

export interface Trays {
  buttons: Record<TrayId, RefObject<HTMLButtonElement | null>>;
  close: () => void;
  open: TrayId | null;
  toggle: (tray: TrayId) => void;
}

const TRAY_ICONS: Record<TrayId, ReactNode> = {
  listening: <WaveIcon />,
  writer: <SparkIcon />,
};

export function useTrays(isHidden: boolean): Trays {
  const [chosen, setChosen] = useState<TrayId | null>(null);
  const listening = useRef<HTMLButtonElement>(null);
  const writer = useRef<HTMLButtonElement>(null);
  if (isHidden && chosen !== null) {
    setChosen(null);
  }
  const buttons = { listening, writer };
  const open = isHidden ? null : chosen;
  return {
    buttons,
    close: () => {
      if (open !== null) {
        buttons[open].current?.focus();
      }
      setChosen(null);
    },
    open,
    toggle: (tray) => {
      setChosen((current) => (current === tray ? null : tray));
    },
  };
}

export function closesOnEscape(trays: Trays): RefCallback<HTMLElement> {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || trays.open === null) {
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

function writerLabel(voice: Voice): string {
  const { agents, preferences } = voice;
  const chosen = agents?.find(({ id }) => id === preferences.agent);
  return chosen?.name ?? "No agent";
}

export function ListeningPicker({
  trays,
  voice,
}: {
  trays: Trays;
  voice: Voice;
}) {
  if (isListeningAsked(voice)) {
    return <TrayButton id="listening" trays={trays} voice={voice} />;
  }
  return (
    <span
      className="dt-voice-picker"
      data-side="start"
      title={LISTENING_GROUP_NAME}
    >
      <WaveIcon />
      <span className="dt-voice-picker-label">{listeningLabel(voice)}</span>
    </span>
  );
}

export function TrayButton({
  id,
  trays,
  voice,
}: {
  id: TrayId;
  trays: Trays;
  voice: Voice;
}) {
  const isListening = id === "listening";
  const name = isListening ? LISTENING_GROUP_NAME : AGENT_NAME;
  const label = isListening ? listeningLabel(voice) : writerLabel(voice);
  return (
    <button
      aria-controls={trays.open === id ? `dt-voice-tray-${id}` : undefined}
      aria-expanded={trays.open === id}
      aria-label={`${name}: ${label}`}
      className="dt-voice-picker"
      data-side={isListening ? "start" : "end"}
      onClick={() => {
        trays.toggle(id);
      }}
      ref={trays.buttons[id]}
      title={name}
      type="button"
    >
      {TRAY_ICONS[id]}
      <span className="dt-voice-picker-label">{label}</span>
      <ChevronDownIcon />
    </button>
  );
}

export function ComposerTray({ trays, voice }: { trays: Trays; voice: Voice }) {
  const { open } = trays;
  if (open === null) {
    return null;
  }
  return (
    <div
      className="dt-voice-tray"
      id={`dt-voice-tray-${open}`}
      key={open}
      ref={presence}
    >
      {open === "listening" ? (
        <ListeningOptions onPicked={trays.close} voice={voice} />
      ) : (
        voice.agents !== null && (
          <AgentChoice agents={voice.agents} voice={voice} />
        )
      )}
    </div>
  );
}
