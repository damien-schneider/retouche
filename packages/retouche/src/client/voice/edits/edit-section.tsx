import type { ListedAgent } from "../../../protocol";
import { useReviewCopy } from "../feedback/copy/use-review-copy";
import { InstallCommand } from "../view/settings/agent/agent-catalog";
import { NoAgentHelp, SignInReason } from "../view/settings/agent/agent-choice";
import {
  AgentSettingFields,
  Reason,
} from "../view/settings/agent/agent-settings";
import { SelectField, type SelectOption } from "../view/settings/choice";
import type { Voice } from "../voice";
import { canEdit, type EditAgent } from "./edit-agent";
import type { EditLog } from "./edit-log";
import { type LiveRun, BusyFaces, StopButton } from "./edit-turn";
import type { EditRun, Edits } from "./use-edits";

const EDITOR_NAME = "Edited by";
export const START_EDITING_NAME = "Start editing";

const NEEDS_ADAPTER = "Needs its ACP adapter";

function editorOption(agent: ListedAgent): SelectOption {
  const option = { label: agent.name, value: agent.id };
  if (agent.kind !== "acp") {
    return { ...option, hint: NEEDS_ADAPTER };
  }
  return agent.state === "signed-out"
    ? { ...option, hint: "Not signed in" }
    : option;
}

function AdapterNeeded({ agent, voice }: { agent: ListedAgent; voice: Voice }) {
  const copier = useReviewCopy(voice);
  const entry = voice.catalog.find(({ id }) => id === agent.adapter);
  if (entry === undefined) {
    return (
      <p className="dt-voice-hint">
        {agent.name} can’t edit here: it has no ACP adapter. Pick another agent,
        or add one to <code>voice.agents</code> with{" "}
        <code>{`kind: "acp"`}</code>.
      </p>
    );
  }
  return (
    <div className="dt-voice-edit-adapter">
      <p className="dt-voice-hint">
        {agent.name} edits through its ACP adapter. Install it:
      </p>
      <InstallCommand copier={copier} entry={entry} />
    </div>
  );
}

// A new model or effort reaches the running agent on its next card.
function steersRun(edits: Edits, agent: ListedAgent): boolean {
  return edits.run.kind === "live" && edits.run.log.agent === agent.name;
}

function EditorExtras({
  agent,
  editAgent,
  voice,
}: {
  agent: ListedAgent;
  editAgent: EditAgent;
  voice: Voice;
}) {
  if (agent.kind !== "acp") {
    return <AdapterNeeded agent={agent} voice={voice} />;
  }
  if (agent.state === "signed-out") {
    return <SignInReason agent={agent} />;
  }
  const { edits } = voice;
  return agent.hasSettings ? (
    <AgentSettingFields
      agent={agent}
      choices={editAgent.choices}
      onChoose={(choices) => {
        editAgent.setChoices(agent.id, choices);
        if (steersRun(edits, agent)) {
          edits.steer(choices);
        }
      }}
    />
  ) : null;
}

/** Which agent edits the code, and how, kept apart from the agent that writes cards. */
export function EditorChoice({
  editAgent,
  voice,
}: {
  editAgent: EditAgent;
  voice: Voice;
}) {
  const { agents, chosen } = editAgent;
  if (chosen === null) {
    return <NoAgentHelp />;
  }
  const { kind } = voice.edits.run;
  return (
    <>
      <SelectField
        about="Kept apart from the agent that writes cards, so each can use its own model."
        isDisabled={kind === "live" || kind === "starting"}
        name={EDITOR_NAME}
        onPick={editAgent.choose}
        options={agents.map(editorOption)}
        value={chosen.id}
      />
      <EditorExtras agent={chosen} editAgent={editAgent} voice={voice} />
    </>
  );
}

export function StartButton({
  agent,
  editAgent,
  edits,
}: {
  agent: ListedAgent;
  editAgent: EditAgent;
  edits: Edits;
}) {
  const isStarting = edits.run.kind === "starting";
  return (
    <button
      aria-busy={isStarting}
      className="dt-copy dt-voice-copy"
      data-variant="primary"
      onClick={() => {
        if (!isStarting) {
          edits.start(agent.id, editAgent.choices);
        }
      }}
      type="button"
    >
      <BusyFaces
        busy="Starting…"
        idle={START_EDITING_NAME}
        isBusy={isStarting}
      />
    </button>
  );
}

export function startableAgent(editAgent: EditAgent): ListedAgent | null {
  const { chosen } = editAgent;
  return chosen !== null && canEdit(chosen) ? chosen : null;
}

function liveText(log: EditLog, voice: Voice): string {
  if (log.approvals.length > 0) {
    return `${log.agent} waits for your OK`;
  }
  const { turn } = log;
  if (turn === null) {
    return `${log.agent} ready to edit`;
  }
  const card = voice.session?.feedback.find(({ id }) => id === turn.card);
  const verb = turn.isUndo ? "undoing" : "applying";
  return card === undefined
    ? `${log.agent} ${verb} what you said`
    : `${log.agent} ${verb} “${card.title}”`;
}

export function LiveLine({ run, voice }: { run: LiveRun; voice: Voice }) {
  const isAsking = run.log.approvals.length > 0;
  return (
    <div
      className="dt-voice-follow dt-voice-edit-live"
      data-state={isAsking ? "waiting" : "following"}
    >
      <span aria-hidden="true" className="dt-voice-follow-dot" />
      <span role="status">{liveText(run.log, voice)}</span>
      <StopButton edits={voice.edits} run={run} />
    </div>
  );
}

// A live turn has its own view, on its card or in the list, and says the refusal there.
function isTurnShown(run: EditRun): boolean {
  return run.kind === "live" && run.log.turn !== null;
}

// A stop you asked for needs no word; a rest or a failure does.
export function EditOutcome({ edits }: { edits: Edits }) {
  const { refusal, run } = edits;
  if (refusal !== null) {
    return isTurnShown(run) ? null : <Reason text={refusal} />;
  }
  if (run.kind !== "idle" || run.ending === null) {
    return null;
  }
  const { end, reason } = run.ending;
  if (end === "failed") {
    return <Reason text={reason} />;
  }
  return end === "rested" ? (
    <p className="dt-voice-note">Edit mode stopped. {reason}</p>
  ) : null;
}
