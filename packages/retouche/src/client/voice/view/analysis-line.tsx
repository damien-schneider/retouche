import { type ReactNode, useEffect, useId, useRef, useState } from "react";

import type { VoiceAgent } from "../../../protocol";
import { pendingPassages } from "../../../voice/session-items";
import { glideIn } from "../../motion/height-glide";
import { AlertIcon, ChevronDownIcon, RetryIcon } from "../../shell/icons";
import type { ReviewCopy } from "../feedback/use-review-copy";
import { PHASE_TRAITS, type Voice } from "../voice";
import { RunActivityView } from "./run/run-activity";
import { NextRun } from "./sent/next-run";
import { RunUsage } from "./sent/run-usage";
import { AgentChoice } from "./settings/agent/agent-choice";
import { RETRY_NAME } from "./voice-problem";

export const RERUN_WITH_NAME = "Re-run with";
export const WRITE_NAME = "Write feedback";

const NOW_EVERY_MS = 30_000;
const AGO = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
const AGO_STEPS: { size: number; unit: Intl.RelativeTimeFormatUnit }[] = [
  { size: 60, unit: "second" },
  { size: 60, unit: "minute" },
  { size: 24, unit: "hour" },
  { size: Number.POSITIVE_INFINITY, unit: "day" },
];

function timeAgo(at: number, now: number): string {
  let amount = Math.min(0, Math.round((at - now) / 1000));
  for (const { size, unit } of AGO_STEPS) {
    if (Math.abs(amount) < size) {
      return AGO.format(unit === "second" ? 0 : amount, unit);
    }
    amount = Math.round(amount / size);
  }
  return "";
}

function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, NOW_EVERY_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, []);
  return now;
}

function othersThan(agent: VoiceAgent, voice: Voice) {
  return (voice.agents ?? []).filter(
    ({ id, state }) => id !== agent.id && state !== "signed-out"
  );
}

function OtherAgents({ agent, voice }: { agent: VoiceAgent; voice: Voice }) {
  return othersThan(agent, voice).map((other) => (
    <button
      className="dt-voice-link"
      key={other.id}
      onClick={() => {
        voice.actions.setPreferences({ agent: other.id });
        voice.actions.analyze();
      }}
      type="button"
    >
      <span>Use {other.name}</span>
    </button>
  ));
}

function FailedLine({
  failure,
  voice,
}: {
  failure: { agent: VoiceAgent; error: string };
  voice: Voice;
}) {
  const recorded = voice.session?.analysis;
  return (
    <div className="dt-voice-analysis" data-state="failed">
      <p className="dt-error">
        <AlertIcon />
        <span>{failure.error}</span>
      </p>
      <button className="dt-btn" onClick={voice.actions.analyze} type="button">
        <RetryIcon />
        <span>{RETRY_NAME}</span>
      </button>
      <OtherAgents agent={failure.agent} voice={voice} />
      {recorded !== undefined && recorded.error !== null && (
        <p className="dt-voice-usage">
          <RunUsage runs={recorded.runs} />
        </p>
      )}
    </div>
  );
}

function RerunGroup({ agent, voice }: { agent: VoiceAgent; voice: Voice }) {
  const labelId = useId();
  return (
    <div aria-labelledby={labelId} className="dt-voice-rerun" role="group">
      <span id={labelId}>{RERUN_WITH_NAME}</span>
      {[agent, ...othersThan(agent, voice)].map((each) => (
        <button
          className="dt-btn"
          key={each.id}
          onClick={() => {
            voice.actions.setPreferences({ agent: each.id });
            voice.actions.analyze();
          }}
          type="button"
        >
          <RetryIcon />
          <span>{each.name}</span>
        </button>
      ))}
    </div>
  );
}

function RunFacts({
  agent,
  at,
  voice,
}: {
  agent: VoiceAgent;
  at: number;
  voice: Voice;
}) {
  const now = useNow();
  const model = voice.session?.analysis.runs.at(-1)?.model ?? null;
  return (
    <span className="dt-voice-run-facts">
      <span>{agent.name}</span>
      {model !== null && <span>{model}</span>}
      <time dateTime={new Date(at).toISOString()}>{timeAgo(at, now)}</time>
    </span>
  );
}

function RunDetails({
  agent,
  children,
  id,
  voice,
}: {
  agent: VoiceAgent;
  children: ReactNode;
  id: string;
  voice: Voice;
}) {
  const runs = voice.session?.analysis.runs ?? [];
  return (
    <div className="dt-voice-fold-body dt-voice-run-details" id={id}>
      <RerunGroup agent={agent} voice={voice} />
      {runs.length > 0 && (
        <p className="dt-voice-usage">
          <RunUsage runs={runs} />
        </p>
      )}
      {children}
    </div>
  );
}

function DoneLine({
  agent,
  at,
  children,
  voice,
}: {
  agent: VoiceAgent;
  at: number;
  children: ReactNode;
  voice: Voice;
}) {
  const bodyId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const facts = <RunFacts agent={agent} at={at} voice={voice} />;
  if (PHASE_TRAITS[voice.phase].isUnderway) {
    return (
      <div className="dt-voice-analysis" data-state="done">
        {facts}
      </div>
    );
  }
  return (
    <div
      className="dt-voice-fold dt-voice-run-done"
      data-open={isOpen}
      ref={ref}
    >
      <button
        aria-controls={bodyId}
        aria-expanded={isOpen}
        className="dt-voice-link dt-voice-fold-toggle dt-voice-run-toggle"
        onClick={() => {
          glideIn(ref, () => {
            setIsOpen(!isOpen);
          });
        }}
        type="button"
      >
        {facts}
        <ChevronDownIcon />
      </button>
      {isOpen && (
        <RunDetails agent={agent} id={bodyId} voice={voice}>
          {children}
        </RunDetails>
      )}
    </div>
  );
}

function failureOf(voice: Voice): { agent: VoiceAgent; error: string } | null {
  const { analysis, session } = voice;
  if (analysis.kind === "failed") {
    return analysis;
  }
  const run = session?.analysis;
  if (!run || run.agent === null || run.error === null) {
    return null;
  }
  return { agent: run.agent, error: run.error };
}

function WriteButton({ voice }: { voice: Voice }) {
  return (
    <button
      className="dt-btn"
      data-variant="primary"
      onClick={voice.actions.analyze}
      type="button"
    >
      <span>{WRITE_NAME}</span>
    </button>
  );
}

function StateLine({
  isAgentChoiceShown,
  preview,
  voice,
}: {
  isAgentChoiceShown: boolean;
  preview: ReactNode;
  voice: Voice;
}) {
  const { agents, analysis, phase, preferences, session } = voice;
  if (agents === null) {
    return null;
  }
  if (agents.length === 0) {
    return isAgentChoiceShown ? null : (
      <AgentChoice agents={agents} isExplained voice={voice} />
    );
  }
  if (session === null) {
    return null;
  }
  if (analysis.kind === "running") {
    return <RunActivityView agent={analysis.agent} feed={voice.run} />;
  }
  const failure = failureOf(voice);
  if (failure) {
    return <FailedLine failure={failure} voice={voice} />;
  }
  const hasPending = pendingPassages(session).length > 0;
  const { isUnderway } = PHASE_TRAITS[phase];
  if (isUnderway && hasPending && !preferences.isLive) {
    return <p className="dt-voice-note">Feedback is written when you stop.</p>;
  }
  const { agent, at } = session.analysis;
  if (at !== null && agent !== null) {
    return (
      <DoneLine agent={agent} at={at} voice={voice}>
        {preview}
      </DoneLine>
    );
  }
  return hasPending && !isUnderway ? <WriteButton voice={voice} /> : null;
}

function isRunTucked(voice: Voice): boolean {
  const run = voice.session?.analysis;
  return (
    !PHASE_TRAITS[voice.phase].isUnderway &&
    voice.analysis.kind !== "running" &&
    failureOf(voice) === null &&
    run !== undefined &&
    run.at !== null &&
    run.agent !== null
  );
}

export function AnalysisLine({
  copier,
  isAgentChoiceShown,
  voice,
}: {
  copier: ReviewCopy;
  isAgentChoiceShown: boolean;
  voice: Voice;
}) {
  const { agents, analysis, session } = voice;
  const isPreviewed =
    agents !== null &&
    agents.length > 0 &&
    analysis.kind !== "running" &&
    session !== null &&
    session.passages.length > 0;
  const preview = isPreviewed ? (
    <NextRun copier={copier} voice={voice} />
  ) : null;
  const isTucked = isRunTucked(voice);
  return (
    <>
      <StateLine
        isAgentChoiceShown={isAgentChoiceShown}
        preview={isTucked ? preview : null}
        voice={voice}
      />
      {!isTucked && preview}
    </>
  );
}
