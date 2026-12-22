import { z } from "zod";

import { RETOUCHE_VERSION } from "../../../protocol";

const LATEST_VERSION = "2025-06-18";

const PROTOCOL_VERSIONS = new Set([LATEST_VERSION, "2025-03-26", "2024-11-05"]);

const RPC_ERRORS = {
  internal: -32_603,
  invalidParams: -32_602,
  invalidRequest: -32_600,
  methodNotFound: -32_601,
  parse: -32_700,
} as const;

export const mcpParamsSchema = z.json().optional();

export type McpParams = z.infer<typeof mcpParamsSchema>;

/** The slice of JSON Schema Retouche's tools describe their arguments with. */
export interface PropertySchema {
  description?: string;
  enum?: readonly string[];
  properties?: Record<string, PropertySchema>;
  required?: string[];
  type?: "object" | "string";
}

interface ToolInput {
  properties: Record<string, PropertySchema>;
  required?: string[];
  type: "object";
}

interface ToolEntry {
  description: string;
  inputSchema: ToolInput;
  name: string;
}

export interface ToolReply {
  isError: boolean;
  text: string;
}

export interface McpTool {
  /** `signal` aborts once nobody waits for the reply: the call was cancelled, or the client left. */
  call: (args: McpParams, signal: AbortSignal) => Promise<ToolReply>;
  entry: ToolEntry;
}

export interface McpPrompt {
  description: string;
  name: string;
  text: () => string;
}

/** What one MCP server offers: the tools and prompts it answers for. */
export interface McpKit {
  prompts: McpPrompt[];
  tools: McpTool[];
}

export interface McpStdio {
  input: NodeJS.ReadableStream;
  output: NodeJS.WritableStream;
}

type EmptyResult = Record<string, never>;

interface TextContent {
  text: string;
  type: "text";
}

interface InitializeResult {
  capabilities: { prompts: EmptyResult; tools: EmptyResult };
  protocolVersion: string;
  serverInfo: { name: string; version: string };
}

interface ToolResult {
  content: TextContent[];
  isError?: true;
}

interface PromptGet {
  description: string;
  messages: { content: TextContent; role: "user" }[];
}

type McpResult =
  | EmptyResult
  | InitializeResult
  | PromptGet
  | ToolResult
  | { prompts: { description: string; name: string }[] }
  | { tools: ToolEntry[] };

type RpcId = number | string;

type McpAnswer =
  | { ok: true; result: McpResult }
  | { code: number; message: string; ok: false };

/** What one request is answered from. */
interface Asked {
  kit: McpKit;
  signal: AbortSignal;
}

type McpMethod = (params: McpParams, asked: Asked) => Promise<McpAnswer>;

const rpcIdSchema = z.union([z.string(), z.number()]);

const requestSchema = z.object({
  id: rpcIdSchema.optional(),
  jsonrpc: z.literal("2.0"),
  method: z.string(),
  params: mcpParamsSchema,
});

type McpRequest = z.infer<typeof requestSchema>;

type Incoming =
  | { kind: "parse" }
  | { id: RpcId | null; kind: "invalid" }
  | { kind: "request"; request: McpRequest };

const looseIdSchema = z.object({ id: rpcIdSchema });

const initializeSchema = z
  .object({ protocolVersion: z.string().optional() })
  .optional();

const namedSchema = z.object({ name: z.string() });

const callSchema = namedSchema.extend({ arguments: mcpParamsSchema });

type ToolCall = z.infer<typeof callSchema>;

const cancelledSchema = z.object({
  method: z.literal("notifications/cancelled"),
  params: z.object({ requestId: rpcIdSchema }),
});

function answer(result: McpResult): McpAnswer {
  return { ok: true, result };
}

function rpcError(code: number, message: string): McpAnswer {
  return { code, message, ok: false };
}

function toolResult({ isError, text }: ToolReply): McpAnswer {
  const content: TextContent[] = [{ text, type: "text" }];
  return answer(isError ? { content, isError } : { content });
}

function method<T>(
  schema: z.ZodType<T>,
  reply: (params: T, asked: Asked) => McpAnswer | Promise<McpAnswer>
): McpMethod {
  return async (params, asked) => {
    const parsed = schema.safeParse(params);
    return parsed.success
      ? await reply(parsed.data, asked)
      : rpcError(RPC_ERRORS.invalidParams, z.prettifyError(parsed.error));
  };
}

async function callTool(
  call: ToolCall,
  { kit, signal }: Asked
): Promise<McpAnswer> {
  const tool = kit.tools.find(({ entry }) => entry.name === call.name);
  return tool === undefined
    ? rpcError(RPC_ERRORS.invalidParams, `Unknown tool: ${call.name}`)
    : toolResult(await tool.call(call.arguments, signal));
}

function getPrompt({ name }: { name: string }, { kit }: Asked): McpAnswer {
  const prompt = kit.prompts.find((candidate) => candidate.name === name);
  if (prompt === undefined) {
    return rpcError(RPC_ERRORS.invalidParams, `Unknown prompt: ${name}`);
  }
  return answer({
    description: prompt.description,
    messages: [
      { content: { text: prompt.text(), type: "text" }, role: "user" },
    ],
  });
}

const METHODS = {
  initialize: method(initializeSchema, (params) => {
    const asked = params?.protocolVersion ?? "";
    return answer({
      capabilities: { prompts: {}, tools: {} },
      protocolVersion: PROTOCOL_VERSIONS.has(asked) ? asked : LATEST_VERSION,
      serverInfo: { name: "retouche", version: RETOUCHE_VERSION },
    });
  }),
  ping: method(mcpParamsSchema, () => answer({})),
  "prompts/get": method(namedSchema, getPrompt),
  "prompts/list": method(mcpParamsSchema, (_params, { kit }) =>
    answer({
      prompts: kit.prompts.map(({ description, name }) => ({
        description,
        name,
      })),
    })
  ),
  "tools/call": method(callSchema, callTool),
  "tools/list": method(mcpParamsSchema, (_params, { kit }) =>
    answer({ tools: kit.tools.map(({ entry }) => entry) })
  ),
} satisfies Record<string, McpMethod>;

function isMethod(name: string): name is keyof typeof METHODS {
  return Object.hasOwn(METHODS, name);
}

function send(
  output: NodeJS.WritableStream,
  id: RpcId | null,
  reply: McpAnswer
) {
  const body = reply.ok
    ? { id, jsonrpc: "2.0", result: reply.result }
    : {
        error: { code: reply.code, message: reply.message },
        id,
        jsonrpc: "2.0",
      };
  output.write(`${JSON.stringify(body)}\n`);
}

function readMessage(line: string): Incoming {
  try {
    const message: unknown = JSON.parse(line);
    const request = requestSchema.safeParse(message);
    if (request.success) {
      return { kind: "request", request: request.data };
    }
    const loose = looseIdSchema.safeParse(message);
    return { id: loose.success ? loose.data.id : null, kind: "invalid" };
  } catch {
    return { kind: "parse" };
  }
}

async function run(request: McpRequest, asked: Asked): Promise<McpAnswer> {
  if (!isMethod(request.method)) {
    return rpcError(
      RPC_ERRORS.methodNotFound,
      `Method not found: ${request.method}`
    );
  }
  try {
    return await METHODS[request.method](request.params, asked);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return rpcError(RPC_ERRORS.internal, message);
  }
}

interface Served {
  /** The requests still being answered; one the client cancelled leaves and gets no reply. */
  calls: Map<RpcId, AbortController>;
  kit: McpKit;
  output: NodeJS.WritableStream;
}

async function handleRequest(
  request: McpRequest,
  { calls, kit, output }: Served
): Promise<void> {
  const cancelled = cancelledSchema.safeParse(request);
  if (cancelled.success) {
    const { requestId } = cancelled.data.params;
    const call = calls.get(requestId);
    calls.delete(requestId);
    call?.abort();
    return;
  }
  const { id } = request;
  if (id === undefined) {
    return;
  }
  const call = new AbortController();
  calls.set(id, call);
  const reply = await run(request, { kit, signal: call.signal });
  if (calls.delete(id)) {
    send(output, id, reply);
  }
}

async function handleLine(line: string, served: Served): Promise<void> {
  const { output } = served;
  if (line.trim() === "") {
    return;
  }
  const incoming = readMessage(line);
  if (incoming.kind === "parse") {
    send(output, null, rpcError(RPC_ERRORS.parse, "Parse error"));
    return;
  }
  if (incoming.kind === "invalid") {
    send(
      output,
      incoming.id,
      rpcError(RPC_ERRORS.invalidRequest, "Invalid request")
    );
    return;
  }
  await handleRequest(incoming.request, served);
}

async function settle(
  handled: Promise<void>,
  pending: Set<Promise<void>>
): Promise<void> {
  try {
    await handled;
  } finally {
    pending.delete(handled);
  }
}

// Not node:readline: it also breaks lines at U+2028, which JSON may hold as is.
async function* linesOf(input: NodeJS.ReadableStream): AsyncGenerator<string> {
  input.setEncoding("utf-8");
  let rest = "";
  for await (const chunk of input) {
    const lines = `${rest}${String(chunk)}`.split("\n");
    rest = lines.pop() ?? "";
    yield* lines;
  }
  yield rest;
}

/** Serves `kit` as an MCP server over newline-delimited JSON-RPC until `input` closes. */
export async function serveKit(stdio: McpStdio, kit: McpKit): Promise<void> {
  const calls = new Map<RpcId, AbortController>();
  const pending = new Set<Promise<void>>();
  for await (const line of linesOf(stdio.input)) {
    const handled = handleLine(line, { calls, kit, output: stdio.output });
    pending.add(handled);
    void settle(handled, pending);
  }
  for (const call of calls.values()) {
    call.abort();
  }
  await Promise.all(pending);
}
