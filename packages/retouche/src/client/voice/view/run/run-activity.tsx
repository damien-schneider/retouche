import {
  type ReactNode,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";

import { clock } from "../../../../clock";
import type { VoiceAgent } from "../../../../protocol";
import type { RunToolState } from "../../../../voice/analysis-wire";
import { presence } from "../../../motion/presence";
import { AlertIcon, CheckIcon } from "../../../shell/icons";
import type {
  RunActivity,
  RunFeed,
  RunTool,
} from "../../session/sync/analysis-run";
import { draftTitles } from "./run-drafts";

export const RUN_TOOLS_NAME = "What the agent looked at";
export const RUN_DRAFTS_NAME = "Cards drafted so far";
export const TOOL_STATE_NAMES: Record<RunToolState, string> = {
  done: "Done",
  failed: "Failed",
  running: "Running",
};

const TOOLS_SHOWN = 4;
const THINKING_SHOWN = 220;
const TICK_MS = 1000;

const TOOL_MARKS: Record<RunToolState, ReactNode> = {
  done: <CheckIcon />,
  failed: <AlertIcon />,
  running: <i />,
};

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

function thinkingTail(thinking: string): string {
  const text = thinking.trim();
  if (text.length <= THINKING_SHOWN) {
    return text;
  }
  const tail = text.slice(-THINKING_SHOWN);
  return `…${tail.slice(tail.indexOf(" ") + 1)}`;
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

function ToolList({ tools }: { tools: RunTool[] }) {
  return (
    <ol aria-label={RUN_TOOLS_NAME} className="dt-voice-run-tools">
      {tools.slice(-TOOLS_SHOWN).map(({ id, state, title }) => (
        <li data-state={state} key={id} ref={presence}>
          <span aria-label={TOOL_STATE_NAMES[state]} role="img">
            {TOOL_MARKS[state]}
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
        <li key={index} ref={presence}>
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
  const thinking = thinkingTail(activity?.thinking ?? "");
  return (
    <div className="dt-voice-run" data-state="running">
      <p className="dt-voice-run-head">
        <span className="dt-voice-shimmer">
          {statusOf(activity, titles.length)}
        </span>
        <span className="dt-voice-run-facts">
          <span>{agent.name}</span>
          {activity !== null && activity.model !== null && (
            <span>{activity.model}</span>
          )}
          {activity && <Elapsed since={activity.startedAt} />}
        </span>
      </p>
      {thinking !== "" && (
        <div className="dt-voice-run-thinking">
          <p>{thinking}</p>
        </div>
      )}
      {activity && activity.tools.length > 0 && (
        <ToolList tools={activity.tools} />
      )}
      {titles.length > 0 && <DraftList titles={titles} />}
    </div>
  );
}
