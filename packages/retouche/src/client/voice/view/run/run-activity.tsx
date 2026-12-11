import { useEffect, useState, useSyncExternalStore } from "react";

import { clock } from "../../../../clock";
import type { VoiceAgent } from "../../../../protocol";
import type { RunToolState } from "../../../../voice/analysis-wire";
import { presence } from "../../../motion/presence";
import type {
  RunActivity,
  RunFeed,
  RunTool,
} from "../../session/sync/analysis-run";
import { ModelTag } from "../settings/agent/model/model-tag";
import { draftPresence } from "./card-landing";
import { draftTitles } from "./run-drafts";
import { ThinkingTail } from "./run-thinking";
import { ActGlyph, OutcomeBadge } from "./tool-glyphs";

export const RUN_TOOLS_NAME = "What the agent looked at";
export const RUN_DRAFTS_NAME = "Cards drafted so far";
export const TOOL_STATE_NAMES: Record<RunToolState, string> = {
  done: "Done",
  failed: "Failed",
  running: "Running",
};

const TOOLS_SHOWN = 4;
const TICK_MS = 1000;

function statusOf(activity: RunActivity | null, drafts: number): string {
  if (activity === null) {
    return "Starting";
  }
  if (activity.answer !== "") {
    return drafts > 0 ? `Writing card ${drafts}` : "Writing feedback";
  }
  if (activity.tools.some(({ state }) => state === "running")) {
    return "Looking at the code";
  }
  if (activity.thinking !== "") {
    return "Thinking";
  }
  return activity.model === null ? "Starting" : "Reading the session";
}

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, TICK_MS);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return <time className="dt-voice-run-time">{clock(now - since)}</time>;
}

export function ToolList({ tools }: { tools: RunTool[] }) {
  return (
    <ol aria-label={RUN_TOOLS_NAME} className="dt-voice-run-tools">
      {tools.slice(-TOOLS_SHOWN).map(({ act, id, state, title }) => (
        <li data-act={act} data-state={state} key={id} ref={presence}>
          <span
            aria-label={TOOL_STATE_NAMES[state]}
            className="dt-voice-chip"
            role="img"
          >
            <ActGlyph act={act} />
            <OutcomeBadge state={state} />
          </span>
          <span
            className={state === "running" ? "dt-voice-shimmer" : undefined}
          >
            {title}
          </span>
        </li>
      ))}
    </ol>
  );
}

function DraftList({ titles }: { titles: string[] }) {
  return (
    <ol aria-label={RUN_DRAFTS_NAME} className="dt-voice-run-drafts">
      {titles.map((title, index) => (
        <li key={index} ref={draftPresence}>
          {title}
        </li>
      ))}
    </ol>
  );
}

export function RunActivityView({
  agent,
  feed,
}: {
  agent: VoiceAgent;
  feed: RunFeed;
}) {
  const activity = useSyncExternalStore(feed.subscribe, feed.read, feed.read);
  const titles = draftTitles(activity?.answer ?? "");
  const status = statusOf(activity, titles.length);
  return (
    <div className="dt-voice-run" data-state="running">
      <p className="dt-voice-run-head">
        <span className="dt-voice-run-status" key={status}>
          <span className="dt-voice-shimmer">{status}</span>
        </span>
        <span className="dt-voice-run-facts">
          <span>{agent.name}</span>
          {activity !== null && activity.model !== null && (
            <ModelTag agentId={agent.id} id={activity.model} />
          )}
          {activity && <Elapsed since={activity.startedAt} />}
        </span>
      </p>
      {activity && (
        <ThinkingTail
          from={activity.thinkingFrom}
          thinking={activity.thinking}
        />
      )}
      {activity && activity.tools.length > 0 && (
        <ToolList tools={activity.tools} />
      )}
      {titles.length > 0 && <DraftList titles={titles} />}
    </div>
  );
}
