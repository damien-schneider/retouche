import {
  type ReactNode,
  type RefCallback,
  type RefObject,
  useRef,
  useState,
} from "react";

import { presence } from "../../../../motion/presence";
import {
  ChevronDownIcon,
  SlidersIcon,
  SparkIcon,
  WaveIcon,
} from "../../../../shell/icons";
import type { Voice } from "../../../voice";
import { AgentChoice, AGENT_NAME } from "../../settings/agent/agent-choice";
import {
  LISTENING_GROUP_NAME,
  ListeningOptions,
  listeningLabel,
} from "../../settings/hearing-choice";
import { VoiceOptions } from "../../settings/voice-options";

export const SETTINGS_NAME = "Settings";

export type TrayId = "listening" | "settings" | "writer";

export interface Trays {
  buttons: Record<TrayId, RefObject<HTMLButtonElement | null>>;
  close: () => void;
  open: TrayId | null;
  toggle: (tray: TrayId) => void;
}

const TRAY_ICONS: Record<Exclude<TrayId, "settings">, ReactNode> = {
  listening: <WaveIcon />,
  writer: <SparkIcon />,
};

export function useTrays(isLive: boolean): Trays {
  const [chosen, setChosen] = useState<TrayId | null>(null);
  const listening = useRef<HTMLButtonElement>(null);
  const settings = useRef<HTMLButtonElement>(null);
  const writer = useRef<HTMLButtonElement>(null);
  const isHidden = isLive && chosen !== null && chosen !== "settings";
  if (isHidden) {
    setChosen(null);
  }
  const buttons = { listening, settings, writer };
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

export function SettingsButton({
  buttonRef,
  isOpen,
  onToggle,
}: {
  buttonRef: RefObject<HTMLButtonElement | null>;
  isOpen: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      aria-controls={isOpen ? "dt-voice-tray-settings" : undefined}
      aria-expanded={isOpen}
      aria-label={SETTINGS_NAME}
      className="icon-btn"
      onClick={onToggle}
      ref={buttonRef}
      title={SETTINGS_NAME}
      type="button"
    >
      <SlidersIcon />
    </button>
  );
}

function TrayBody({
  onPicked,
  open,
  voice,
}: {
  onPicked: () => void;
  open: TrayId;
  voice: Voice;
}) {
  if (open === "listening") {
    return <ListeningOptions onPicked={onPicked} voice={voice} />;
  }
  if (open === "settings") {
    return (
      <div aria-label={SETTINGS_NAME} role="group">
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
      <TrayBody onPicked={trays.close} open={open} voice={voice} />
    </div>
  );
}
