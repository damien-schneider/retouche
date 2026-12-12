import {
  CreateElicitationRequest,
  type CreateElicitationResponse,
  type ElicitationContentValue,
  ElicitationPropertySchema,
  type RequestPermissionOutcome,
  type RequestPermissionRequest,
} from "@agentclientprotocol/sdk";

import type {
  ApplyLine,
  ApprovalOption,
} from "../../../voice/apply/apply-wire";
import { deferred } from "../../deferred";
import { type ApplyLog, readAnswer } from "./apply-files";

const DISMISSED: CreateElicitationResponse = { action: "cancel" };

interface Pending {
  optionIds: ReadonlySet<string>;
  /** The page's pick, or null when the question closed unanswered. */
  resolve: (optionId: string | null) => void;
}

/** What the page shows: the agent's question and its options as buttons. */
interface Question {
  options: ApprovalOption[];
  title: string;
}

/**
 * The agent's permission requests and forms, written down with its own options
 * and answered by the page. Retouche never picks an option itself.
 */
export interface Approvals {
  ask: (request: RequestPermissionRequest) => Promise<RequestPermissionOutcome>;
  /** Answers every open question as closed, as ACP requires on cancel, and every later one too. */
  cancelAll: () => void;
  /** Reads the page's answers and settles the questions they answer. */
  check: () => Promise<void>;
  /** A form of one pick or one yes/no goes to the page; any other form is dismissed. */
  fill: (
    request: CreateElicitationRequest
  ) => Promise<CreateElicitationResponse>;
}

interface ApprovalsSetting {
  folder: string;
  log: ApplyLog;
  /** Keeps ids apart between runs, so an answer meant for an earlier run never lands on this one. */
  runId: number;
}

interface Ledger {
  log: ApplyLog;
  pending: Map<string, Pending>;
}

function settle(ledger: Ledger, id: string, optionId: string | null): void {
  const waiting = ledger.pending.get(id);
  if (waiting === undefined) {
    return;
  }
  ledger.pending.delete(id);
  const chosen =
    optionId !== null && waiting.optionIds.has(optionId) ? optionId : null;
  ledger.log.write({ id, kind: "answered", optionId: chosen });
  waiting.resolve(chosen);
}

function permissionQuestion(request: RequestPermissionRequest): Question {
  return {
    options: request.options.map(({ kind, name, optionId }) => ({
      id: optionId,
      kind,
      name,
    })),
    title: request.toolCall.title ?? "A tool call",
  };
}

function permissionOutcome(optionId: string | null): RequestPermissionOutcome {
  return optionId === null
    ? { outcome: "cancelled" }
    : { optionId, outcome: "selected" };
}

interface FormChoice {
  id: string;
  name: string;
  value: ElicitationContentValue;
}

const YES_NO: FormChoice[] = [
  { id: "true", name: "Yes", value: true },
  { id: "false", name: "No", value: false },
];

/** What a field lets you pick: a yes/no, or a string from a list; nothing for a field you would type into. */
function fieldChoices(field: ElicitationPropertySchema): FormChoice[] {
  if (ElicitationPropertySchema.isBoolean(field)) {
    return YES_NO;
  }
  if (!ElicitationPropertySchema.isString(field)) {
    return [];
  }
  if (field.oneOf !== undefined && field.oneOf !== null) {
    return field.oneOf.map((option) => ({
      id: option.const,
      name: option.title,
      value: option.const,
    }));
  }
  return (field.enum ?? []).map((value) => ({ id: value, name: value, value }));
}

interface FormPick {
  choices: FormChoice[];
  property: string;
  title: string;
}

/** The form as one pick, or null when it is anything else: a URL, several fields, a field to type into. */
function formPick(request: CreateElicitationRequest): FormPick | null {
  if (!CreateElicitationRequest.isForm(request)) {
    return null;
  }
  const fields = Object.entries(request.requestedSchema.properties ?? {});
  const [field] = fields;
  if (fields.length !== 1 || field === undefined) {
    return null;
  }
  const [property, schema] = field;
  const choices = fieldChoices(schema);
  return choices.length === 0
    ? null
    : { choices, property, title: request.message };
}

function pickQuestion({ choices, title }: FormPick): Question {
  return {
    options: choices.map(({ id, name }) => ({ id, kind: null, name })),
    title,
  };
}

function pickResponse(
  { choices, property }: FormPick,
  optionId: string | null
): CreateElicitationResponse {
  const chosen = choices.find(({ id }) => id === optionId);
  return chosen === undefined
    ? DISMISSED
    : { action: "accept", content: { [property]: chosen.value } };
}

function questionLine(id: string, question: Question): ApplyLine {
  return { id, kind: "approval", ...question };
}

export function createApprovals(setting: ApprovalsSetting): Approvals {
  const { folder, log, runId } = setting;
  const ledger: Ledger = { log, pending: new Map() };
  const { pending } = ledger;
  let asked = 0;
  let isClosed = false;
  const pose = async (question: Question): Promise<string | null> => {
    if (isClosed) {
      return null;
    }
    asked += 1;
    const id = `a-${runId}-${asked}`;
    const { promise, resolve } = deferred<string | null>();
    const optionIds = new Set(question.options.map((option) => option.id));
    pending.set(id, { optionIds, resolve });
    log.write(questionLine(id, question));
    return await promise;
  };
  return {
    ask: async (request) =>
      permissionOutcome(await pose(permissionQuestion(request))),
    cancelAll: () => {
      isClosed = true;
      for (const id of pending.keys()) {
        settle(ledger, id, null);
      }
    },
    check: async () => {
      const answers = await Promise.all(
        [...pending.keys()].map(async (id) => ({
          answer: await readAnswer(folder, id),
          id,
        }))
      );
      for (const { answer, id } of answers) {
        if (answer !== undefined) {
          settle(ledger, id, answer);
        }
      }
    },
    fill: async (request) => {
      const pick = formPick(request);
      return pick === null
        ? DISMISSED
        : pickResponse(pick, await pose(pickQuestion(pick)));
    },
  };
}
