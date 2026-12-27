import { AlertIcon, SparkIcon, WaveIcon } from "../../../shell/icons";
import type {
  TrayView,
  TrayViews,
} from "../../../voice/view/composer/pickers/composer-tray";
import { VoiceComposer } from "../../../voice/view/composer/voice-composer";
import type { Reason } from "../../../voice/view/problem/problem-reason";
import {
  BROWSER_NAME,
  LanguageSelect,
  LISTENING_GROUP_NAME,
} from "../../../voice/view/settings/language-select";
import type { Live } from "../../live";
import { LIVE_HINTS } from "../live-hints";
import { AgentSection, WHERE_NAME } from "./agent/agent-section";

function listeningTray({ actions, language }: Live): TrayView {
  return {
    body: language !== null && (
      <div>
        <LanguageSelect language={language} onPick={actions.setLanguage} />
      </div>
    ),
    fixes: ["language"],
    icon: <WaveIcon />,
    isBusy: false,
    // Where the app's route transcribes, any language is heard and nothing is left to pick.
    isOffered: language !== null,
    label: BROWSER_NAME,
    name: LISTENING_GROUP_NAME,
  };
}

function isAgentLost({ listener }: Live): boolean {
  return listener.kind === "off" && listener.problem === "gone";
}

function whereLabel(live: Live, isSentToSite: boolean): string {
  if (live.listener.kind === "connected") {
    return "Coding agent";
  }
  if (isAgentLost(live)) {
    return "Disconnected";
  }
  return isSentToSite ? "Site’s team" : "This browser";
}

function whereTray(live: Live, isSentToSite: boolean): TrayView {
  return {
    body: <AgentSection live={live} />,
    fixes: [],
    icon: isAgentLost(live) ? <AlertIcon /> : <SparkIcon />,
    isBusy: false,
    isOffered: true,
    label: whereLabel(live, isSentToSite),
    name: WHERE_NAME,
  };
}

function reasonOf({ actions, problem }: Live): Reason | null {
  return problem === null
    ? null
    : {
        hint: LIVE_HINTS[problem],
        onRetry: problem === "save-failed" ? actions.retry : null,
      };
}

/** The composer on a deployed site, whose trays pick the language and who gets the session. */
export function LiveComposer({
  isSentToSite,
  live,
}: {
  isSentToSite: boolean;
  live: Live;
}) {
  const views: TrayViews = {
    agent: whereTray(live, isSentToSite),
    listening: listeningTray(live),
  };
  return <VoiceComposer reason={reasonOf(live)} views={views} voice={live} />;
}
