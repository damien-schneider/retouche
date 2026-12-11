import type {
  RequestPermissionOutcome,
  RequestPermissionRequest,
} from "@agentclientprotocol/sdk";

import type { ApplyLine } from "../../../voice/apply/apply-wire";
import { deferred } from "../../deferred";
import { type ApplyLog, readAnswer } from "./apply-files";

const CANCELLED: RequestPermissionOutcome = { outcome: "cancelled" };

interface Pending {
  optionIds: ReadonlySet<string>;
  resolve: (outcome: RequestPermissionOutcome) => void;
}

/**
 * The agent's permission requests, written down with its own options and
 * answered by the page. Retouche never picks an option itself.
 */
export interface Approvals {
  ask: (request: RequestPermissionRequest) => Promise<RequestPermissionOutcome>;
  /** Answers every open request `cancelled`, as ACP requires on cancel, and every later one too. */
  cancelAll: () => void;
  /** Reads the page's answers and settles the requests they answer. */
  check: () => Promise<void>;
}

interface ApprovalsSetting {
  folder: string;
  log: ApplyLog;
  /** Keeps ids apart between runs, so an answer meant for an earlier run never lands on this one. */
  runId: number;
}

function outcomeOf(
  pending: Pending,
  optionId: string | null
): RequestPermissionOutcome {
  return optionId !== null && pending.optionIds.has(optionId)
    ? { optionId, outcome: "selected" }
    : CANCELLED;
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
  const outcome = outcomeOf(waiting, optionId);
  const chosen = outcome.outcome === "selected" ? outcome.optionId : null;
  ledger.log.write({ id, kind: "answered", optionId: chosen });
  waiting.resolve(outcome);
}

function approvalLine(
  id: string,
  request: RequestPermissionRequest
): ApplyLine {
  return {
    id,
    kind: "approval",
    options: request.options.map(({ kind, name, optionId }) => ({
      id: optionId,
      kind,
      name,
    })),
    title: request.toolCall.title ?? "A tool call",
  };
}

export function createApprovals(setting: ApprovalsSetting): Approvals {
  const { folder, log, runId } = setting;
  const ledger: Ledger = { log, pending: new Map() };
  const { pending } = ledger;
  let asked = 0;
  let isClosed = false;
  return {
    ask: async (request) => {
      if (isClosed) {
        return CANCELLED;
      }
      asked += 1;
      const id = `a-${runId}-${asked}`;
      const { promise, resolve } = deferred<RequestPermissionOutcome>();
      const optionIds = new Set(
        request.options.map(({ optionId }) => optionId)
      );
      pending.set(id, { optionIds, resolve });
      log.write(approvalLine(id, request));
      return await promise;
    },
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
  };
}
