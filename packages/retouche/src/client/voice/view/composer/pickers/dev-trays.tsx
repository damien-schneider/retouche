import { SparkIcon, WaveIcon } from "../../../../shell/icons";
import { FollowSection } from "../../../follow/follow-tray";
import { needsLanguage, PHASE_TRAITS, type Voice } from "../../../voice";
import { AgentChoice, AGENT_NAME } from "../../settings/agent/agent-choice";
import {
  ListeningOptions,
  listeningLabel,
} from "../../settings/hearing-choice";
import {
  LanguageSelect,
  LISTENING_GROUP_NAME,
} from "../../settings/language-select";
import type { TrayView, TrayViews } from "./composer-tray";

// While it hears, the listening tray can only change the language, which a transcriber does not take.
function listeningOffer(voice: Voice): "language" | "options" | null {
  const { phase, preferences } = voice;
  if (!PHASE_TRAITS[phase].isUnderway || phase === "paused") {
    return "options";
  }
  return needsLanguage(preferences.hearing) ? "language" : null;
}

function listeningTray(voice: Voice): TrayView {
  const { actions, isChecking, preferences } = voice;
  const offer = listeningOffer(voice);
  return {
    body:
      offer === "language" ? (
        <LanguageSelect
          language={preferences.language}
          onPick={(language) => {
            actions.setPreferences({ language });
          }}
        />
      ) : (
        <ListeningOptions voice={voice} />
      ),
    fixes: ["hearing", "language"],
    icon: <WaveIcon />,
    isBusy: isChecking,
    isOffered: offer !== null,
    label: listeningLabel(voice),
    name: LISTENING_GROUP_NAME,
  };
}

function writerLabel({ agents, preferences }: Voice): string {
  const chosen = agents?.find(({ id }) => id === preferences.agent);
  return chosen?.name ?? "No agent";
}

// Needs an agent to pick or a way for one to follow, and holds its place until the route says which.
function writerTray(voice: Voice): TrayView {
  const { agents, follow, isChecking } = voice;
  return {
    body: (
      <>
        {agents !== null && <AgentChoice agents={agents} voice={voice} />}
        {follow !== null && <FollowSection setup={follow} voice={voice} />}
      </>
    ),
    fixes: [],
    icon: <SparkIcon />,
    isBusy: isChecking,
    isOffered: isChecking || agents !== null || follow !== null,
    label: writerLabel(voice),
    name: AGENT_NAME,
  };
}

export function devTrays(voice: Voice): TrayViews {
  return { agent: writerTray(voice), listening: listeningTray(voice) };
}
