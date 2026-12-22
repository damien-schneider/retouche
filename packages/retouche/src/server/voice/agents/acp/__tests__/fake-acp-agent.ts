import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import type { AcpAgentConfig } from "../../../voice-options";

export const FAKE_AGENT_NAME = "Fake Agent";

export type FakeFlag =
  | "--auth"
  | "--config-options"
  | "--crash"
  | "--dies-opening"
  | "--hang"
  | "--ignore-term"
  | "--image-prompts"
  | "--internal-error"
  | "--only-allow"
  | "--model"
  | "--modes"
  | "--permission"
  | "--refuse"
  | "--straggler"
  | "--tool-calls"
  | "--usage"
  | "--write-modes";

const SCRIPT = String.raw`
const fs = require("node:fs");
const readline = require("node:readline");
const [log, ...flags] = process.argv.slice(2);
const has = (flag) => flags.includes(flag);
const record = (entry) => fs.appendFileSync(log, JSON.stringify(entry) + "\n");
const send = (message) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
const update = (update) => send({ method: "session/update", params: { sessionId: "s1", update } });
const chunk = (text) => update({ sessionUpdate: "agent_message_chunk", content: { type: "text", text } });
let promptId = null;
let nextId = 100;
const waiting = new Map();
const usage = { inputTokens: 1200, outputTokens: 300, cachedReadTokens: 800, totalTokens: 1500 };
const finish = (stopReason) => send({ id: promptId, result: has("--usage") ? { stopReason, usage } : { stopReason } });
const ask = (method, params) => {
  let resolve;
  const promise = new Promise((settle) => { resolve = settle; });
  const id = nextId++;
  waiting.set(id, resolve);
  send({ id, method, params });
  return promise;
};
function runTools() {
  update({ sessionUpdate: "tool_call", toolCallId: "read-1", title: "Read src/app.tsx", kind: "read", status: "pending" });
  update({ sessionUpdate: "tool_call_update", toolCallId: "read-1", status: "in_progress" });
  update({ sessionUpdate: "tool_call_update", toolCallId: "read-1", content: [] });
  update({ sessionUpdate: "tool_call_update", toolCallId: "read-1", status: "completed" });
  update({ sessionUpdate: "tool_call", toolCallId: "grep-1", title: "rg Obs", kind: "search", status: "in_progress" });
  update({ sessionUpdate: "tool_call_update", toolCallId: "grep-1", status: "failed" });
}
function answer() {
  if (has("--tool-calls")) {
    runTools();
  }
  update({ sessionUpdate: "agent_thought_chunk", content: { type: "text", text: "I think {not this}" } });
  update({ sessionUpdate: "plan", entries: [{ content: "{plan}", priority: "high", status: "pending" }] });
  const reply = process.env.FAKE_ACP_REPLY ?? "";
  const middle = Math.floor(reply.length / 2);
  chunk("Here it is: " + reply.slice(0, middle));
  chunk(reply.slice(middle) + " Done.");
  if (has("--usage")) {
    update({ sessionUpdate: "usage_update", used: 48000, size: 200000, cost: { amount: 0.004, currency: "USD" } });
    update({ sessionUpdate: "usage_update", used: 52000, size: 200000, cost: { amount: 0.0123, currency: "USD" } });
  }
  finish(has("--refuse") ? "refusal" : "end_turn");
}
const permissionOptions = has("--only-allow")
  ? [{ optionId: "yes", name: "Allow", kind: "allow_once" }, { optionId: "always", name: "Always", kind: "allow_always" }]
  : [{ optionId: "yes", name: "Allow", kind: "allow_once" }, { optionId: "never", name: "Never", kind: "reject_always" }, { optionId: "no", name: "Reject", kind: "reject_once" }];
async function prompt() {
  if (has("--crash")) {
    process.stderr.write("warming up\nFake agent lost its connection\n");
    process.exit(3);
  }
  if (has("--hang")) {
    return;
  }
  if (has("--internal-error")) {
    send({ id: promptId, error: { code: -32603, message: "Internal error", data: { details: "Your plan has no credit left" } } });
    return;
  }
  if (has("--permission")) {
    const permit = (toolCall) => ask("session/request_permission", { sessionId: "s1", toolCall, options: permissionOptions });
    const here = [{ path: process.cwd() }];
    update({ sessionUpdate: "tool_call", toolCallId: "view", title: "view", kind: "read", locations: here });
    await permit({ toolCallId: "view", title: "view" });
    await permit({ toolCallId: "grep", title: "grep", kind: "search", locations: [{ path: "." }], rawInput: { path: "." } });
    update({ sessionUpdate: "tool_call", toolCallId: "write", title: "write", kind: "read", locations: here });
    update({ sessionUpdate: "tool_call_update", toolCallId: "write", kind: "edit" });
    await permit({ toolCallId: "write", title: "write" });
    await permit({ toolCallId: "shell", title: "shell", kind: "execute", locations: here });
    await permit({ toolCallId: "mystery", title: "mystery", locations: here });
    await permit({ toolCallId: "hosts", title: "hosts", kind: "read", locations: [{ path: "/etc/hosts" }] });
    await permit({ toolCallId: "parent", title: "parent", kind: "search", locations: [{ path: ".." }] });
    await permit({ toolCallId: "unnamed", title: "unnamed", kind: "read" });
    await permit({ toolCallId: "smuggled", title: "smuggled", kind: "read", locations: here, rawInput: { file_path: "/etc/hosts" } });
    update({ sessionUpdate: "tool_call", toolCallId: "late", title: "late", kind: "read", locations: [{ path: "/etc" }] });
    await permit({ toolCallId: "late", title: "late", locations: here });
    fs.symlinkSync("/etc", "linked");
    await permit({ toolCallId: "linked", title: "linked", kind: "read", locations: [{ path: "linked/hosts" }] });
    await ask("fs/read_text_file", { sessionId: "s1", path: "/etc/hosts" });
    await ask("terminal/create", { sessionId: "s1", command: "ls" });
  }
  answer();
}
const state = { mode: "code", model: "fake-small", effort: "medium" };
const select = (id, name, category, options) => ({ id, name, category, type: "select", currentValue: state[id], options });
const configOptions = () => [
  select("mode", "Mode", "mode", [{ value: "code", name: "Code" }, { value: "read-only", name: "Read only" }, { value: "fast", name: "Fast" }]),
  select("model", "Model", "model", [
    { group: "fast", name: "Fast", options: [{ value: "fake-small", name: "Fake Small", description: "Quick answers" }] },
    { group: "smart", name: "Smart", options: [{ value: "fake-large", name: "Fake Large" }] },
  ]),
  select("effort", "Effort", "thought_level", [
    { value: "low", name: "Low" }, { value: "medium", name: "Medium" }, { value: "high", name: "High" },
    ...(state.model === "fake-large" ? [{ value: "max", name: "Max" }] : []),
  ]),
  { id: "web", name: "Web search", type: "boolean", currentValue: false },
];
const modesOf = () => has("--write-modes")
  ? { currentModeId: "code", availableModes: [{ id: "code", name: "Code" }, { id: "architect", name: "Architect" }] }
  : { currentModeId: "build", availableModes: [{ id: "build", name: "Build" }, { id: "ask", name: "Ask" }] };
const models = { currentModelId: "fake-model-1", availableModels: [{ modelId: "fake-model-1", name: "Fake" }, { modelId: "fake-model-2", name: "Fake Large" }] };
const handlers = {
  initialize: (message) => send({ id: message.id, result: { protocolVersion: 1, agentCapabilities: { promptCapabilities: { image: has("--image-prompts") } }, authMethods: [] } }),
  "session/new": (message) => {
    if (has("--dies-opening")) {
      process.stderr.write("Unknown option --acp\n");
      process.exit(2);
    }
    if (has("--auth")) {
      send({ id: message.id, error: { code: -32000, message: "Authentication required" } });
      return;
    }
    const legacy = { ...((has("--modes") || has("--write-modes")) && { modes: modesOf() }), ...(has("--model") && { models }) };
    send({ id: message.id, result: { sessionId: "s1", ...legacy, ...(has("--config-options") && { configOptions: configOptions() }) } });
  },
  "session/set_mode": (message) => send({ id: message.id, result: {} }),
  "session/set_model": (message) => send({ id: message.id, result: {} }),
  "session/set_config_option": (message) => {
    state[message.params.configId] = message.params.value;
    send({ id: message.id, result: { configOptions: configOptions() } });
  },
  "session/prompt": (message) => { promptId = message.id; void prompt(); },
  "session/cancel": () => finish("cancelled"),
};
record({ pid: process.pid });
if (has("--ignore-term")) {
  process.on("SIGTERM", () => {});
}
if (has("--straggler")) {
  const straggler = require("node:child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: ["ignore", "ignore", "inherit"] });
  record({ straggler: straggler.pid });
}
readline.createInterface({ input: process.stdin }).on("line", (line) => {
  const message = JSON.parse(line);
  record({ message });
  if (message.method === undefined) {
    waiting.get(message.id)?.(message);
    return;
  }
  handlers[message.method]?.(message);
});
`;

const messageSchema = z.object({
  error: z.object({ code: z.number() }).optional(),
  id: z.number().optional(),
  method: z.string().optional(),
  params: z.unknown().optional(),
  result: z.unknown().optional(),
});

const entrySchema = z.union([
  z.object({ pid: z.number() }),
  z.object({ straggler: z.number() }),
  z.object({ message: messageSchema }),
]);

export type ReceivedMessage = z.infer<typeof messageSchema>;

export interface FakeAcpAgent {
  config: AcpAgentConfig;
  received: () => ReceivedMessage[];
  running: () => boolean;
  /** Runs this agent from a script of another name, whose own arguments follow. */
  startCode: string;
  stopStragglers: () => void;
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export function fakeAcpAgent(sandbox: string, flags: FakeFlag[]): FakeAcpAgent {
  const folder = mkdtempSync(join(sandbox, "agent-"));
  const script = join(folder, "fake-acp-agent.cjs");
  const log = join(folder, "received.jsonl");
  writeFileSync(script, SCRIPT);
  const entries = (): z.infer<typeof entrySchema>[] =>
    existsSync(log)
      ? readFileSync(log, "utf-8")
          .trim()
          .split("\n")
          .map((line) => entrySchema.parse(JSON.parse(line)))
      : [];
  return {
    config: {
      args: [script, log, ...flags],
      command: process.execPath,
      kind: "acp",
      name: FAKE_AGENT_NAME,
    },
    received: () =>
      entries().flatMap((entry) => ("message" in entry ? [entry.message] : [])),
    running: () =>
      entries().some((entry) => "pid" in entry && isAlive(entry.pid)),
    startCode: `process.argv.splice(1, 1, ...${JSON.stringify([script, log, ...flags])});
require(${JSON.stringify(script)});`,
    stopStragglers: () => {
      for (const entry of entries()) {
        if ("straggler" in entry && isAlive(entry.straggler)) {
          process.kill(entry.straggler, "SIGKILL");
        }
      }
    },
  };
}
