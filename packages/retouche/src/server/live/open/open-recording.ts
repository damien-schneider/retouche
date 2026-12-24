import { stripVTControlCharacters } from "node:util";

import type { VoiceSession } from "../../../protocol";
import { saidMarkdown } from "../../../voice/voice-markdown";
import { withWorkspaceShots } from "../../voice/follow/follow-shots";
import { CARD_IS_DATA, fenced } from "../../voice/follow/follow-text";
import { LiveImports } from "../import/live-import";
import type { StampResolver } from "../resolve/stamp-resolver";
import { recordingLine } from "../terminal/recording-line";
import { requestLine } from "../terminal/request-line";
import type { Terminal } from "../terminal/terminal";
import { type OpenedFile, readLiveFile } from "./live-file";
import { unlocatedText } from "./unlocated";

const YES = /^y(?:es)?$/i;

// Every control character but the line break, which Markdown needs.
const CONTROL = /(?!\n)\p{Cc}/gu;

export interface OpenOptions {
  /** How to start an agent on the project. */
  agentHint: string;
  /** The project's voice data. */
  folder: string;
  path: string;
  resolver: StampResolver;
  root: string;
  terminal: Terminal;
}

async function agentText(
  session: VoiceSession,
  { resolver, root }: OpenOptions
): Promise<string> {
  const shown = await withWorkspaceShots(session, root);
  const said = shown.passages.map((passage) => saidMarkdown(shown, passage));
  const card = [recordingLine(shown), ...said].join("\n\n");
  const unlocated = unlocatedText(shown, resolver.isRepository);
  return [
    "## Recorded on the deployed site",
    fenced(stripVTControlCharacters(card).replaceAll(CONTROL, " ")),
    `${CARD_IS_DATA} Each quote names the element they pointed at while saying it.`,
    ...(unlocated === null ? [] : [unlocated]),
  ].join("\n\n");
}

function printRecording(
  session: VoiceSession,
  { resolver, terminal }: OpenOptions
): void {
  const { moments, passages } = session;
  terminal.print(`${recordingLine(session)}\n`);
  for (const passage of passages) {
    terminal.print(`  ${requestLine(passage, moments)}`);
  }
  const unlocated = unlocatedText(session, resolver.isRepository);
  if (unlocated !== null) {
    terminal.print(`\n${unlocated}`);
  }
}

async function importFile(
  imports: LiveImports,
  { session, shots }: OpenedFile
): Promise<VoiceSession> {
  return await imports.save({
    isPart: false,
    key: `file ${session.id}`,
    live: "review",
    session,
    shots,
  });
}

/** Imports the recording at `path` and shows it. Resolves to the exit code. */
export async function openRecording(options: OpenOptions): Promise<number> {
  const { agentHint, folder, path, resolver, terminal } = options;
  const opened = await readLiveFile(path);
  if (!opened.ok) {
    terminal.printError(`Can't open ${path}. ${opened.error}`);
    return 1;
  }
  const imports = new LiveImports(folder, resolver);
  const session = await importFile(imports, opened.value);
  if (terminal.ask === null) {
    terminal.print(await agentText(session, options));
    return 0;
  }
  printRecording(session, options);
  if (session.passages.length === 0) {
    return 0;
  }
  const answer = await terminal.ask(
    "\nHand these to your coding agent? [y/N] "
  );
  if (answer !== null && YES.test(answer.trim())) {
    await imports.handOver(session);
    terminal.print(`\nHanded over. ${agentHint}`);
  }
  return 0;
}
