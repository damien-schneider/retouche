import { useId } from "react";

import type {
  VoiceAgent,
  VoiceAnalysisRun,
  VoiceSession,
} from "../../../protocol";
import { pendingPassages } from "../../../voice/session-items";
import { AlertIcon, RetryIcon, UsageIcon } from "../../shell/icons";
import { InfoTip } from "../../shell/info-tip";
import { PHASE_TRAITS, type Voice } from "../voice";
import { timeAgo, useNow } from "./history/time-ago";
import { RETRY_NAME } from "./problem/problem-reason";
import { RunActivityView } from "./run/run-activity";
import { RunUsage, runTokens } from "./sent/run-usage";
import { ModelTag } from "./settings/agent/model/model-tag";

export const WRITE_NAME = "Write feedback";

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
  const hasUsage = Boolean(recorded?.runs.at(-1)?.usage);
  return (
    <div className="dt-voice-analysis" data-state="failed">
      <p className="dt-error" role="alert">
        <AlertIcon />
        <span>{failure.error}</span>
      </p>
      <button className="dt-btn" onClick={voice.actions.analyze} type="button">
        <RetryIcon />
        <span>{RETRY_NAME}</span>
      </button>
      <OtherAgents agent={failure.agent} voice={voice} />
      {recorded !== undefined && recorded.error !== null && hasUsage && (
        <p className="dt-voice-usage">
          <RunUsage runs={recorded.runs} />
        </p>
      )}
    </div>
  );
}

function RunFacts({
  agent,
  tokens,
}: {
  agent: VoiceAgent;
  tokens: string | null;
}) {
  return (
    <span className="dt-voice-run-facts">
      <span>{agent.name}</span>
      {tokens !== null && (
        <span className="dt-voice-run-tokens">
          <UsageIcon />
          {tokens}
        </span>
      )}
    </span>
  );
}

function WrittenAt({ at }: { at: number }) {
  const now = useNow();
  return (
    <p className="dt-voice-written">
      <time dateTime={new Date(at).toISOString()}>{timeAgo(at, now)}</time>
    </p>
  );
}

// The model and every count, behind the run line.
function RunDetails({
  agent,
  runs,
}: {
  agent: VoiceAgent;
  runs: VoiceAnalysisRun[];
}) {
  const model = runs.at(-1)?.model ?? null;
  return (
    <span className="dt-voice-run-details">
      {model !== null && (
        <span className="dt-voice-usage-line">
          <ModelTag agentId={agent.id} id={model} />
        </span>
      )}
      <RunUsage runs={runs} />
    </span>
  );
}

interface WrittenRun {
  agent: VoiceAgent;
  at: number;
  // It read what was said and no card is left of it, not even a dismissed one.
  isEmpty: boolean;
  runs: VoiceAnalysisRun[];
}

// The last run that wrote feedback, or null while none has, or when it failed.
export function writtenRun({
  analysis,
  dismissed,
  feedback,
}: VoiceSession): WrittenRun | null {
  const { agent, at, error, runs } = analysis;
  const isEmpty = feedback.length === 0 && dismissed.length === 0;
  return agent === null || at === null || error !== null
    ? null
    : { agent, at, isEmpty, runs };
}

// Sits in the conversation under the replies the run wrote, so what is said afterwards lands below it.
export function WrittenRunLine({ run }: { run: WrittenRun }) {
  const { agent, at, isEmpty, runs } = run;
  const tipId = useId();
  const facts = (
    <RunFacts agent={agent} tokens={runTokens(runs.at(-1)?.usage ?? null)} />
  );
  return (
    <div className="dt-voice-written-run">
      {isEmpty && (
        <p className="dt-voice-note">No change found in what you said.</p>
      )}
      <div className="dt-voice-analysis" data-state="done">
        {runs.length === 0 ? (
          facts
        ) : (
          <InfoTip about={agent.name} id={tipId} label={facts}>
            <RunDetails agent={agent} runs={runs} />
          </InfoTip>
        )}
      </div>
      <WrittenAt at={at} />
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

export function AnalysisLine({ voice }: { voice: Voice }) {
  const { agents, analysis, phase, session } = voice;
  if (agents === null || agents.length === 0 || session === null) {
    return null;
  }
  if (analysis.kind === "running") {
    return <RunActivityView agent={analysis.agent} feed={voice.run} />;
  }
  const failure = failureOf(voice);
  if (failure) {
    return <FailedLine failure={failure} voice={voice} />;
  }
  const isAskable =
    writtenRun(session) === null &&
    !PHASE_TRAITS[phase].isUnderway &&
    !voice.isSettling &&
    pendingPassages(session).length > 0;
  return isAskable ? <WriteButton voice={voice} /> : null;
}
