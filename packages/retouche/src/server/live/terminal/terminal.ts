import { createInterface } from "node:readline/promises";

export interface Terminal {
  /** The answer, or null when the person left instead. Null where nobody can answer. */
  ask: ((question: string) => Promise<string | null>) | null;
  print: (text: string) => void;
  printError: (text: string) => void;
}

async function askOnce(
  question: string,
  stop: AbortController
): Promise<string | null> {
  const lines = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const left = new AbortController();
  const signal = AbortSignal.any([stop.signal, left.signal]);
  // While a question is open, Ctrl+C reaches the prompt and not the process.
  lines.once("SIGINT", () => {
    stop.abort();
  });
  lines.once("close", () => {
    left.abort();
  });
  try {
    return await lines.question(question, { signal });
  } catch (error) {
    if (signal.aborted) {
      process.stdout.write("\n");
      return null;
    }
    throw error;
  } finally {
    lines.close();
  }
}

/** This process's terminal. Ctrl+C at a question aborts `stop`. */
export function processTerminal(stop: AbortController): Terminal {
  const canAnswer = process.stdin.isTTY && process.stdout.isTTY;
  return {
    ask: canAnswer ? async (question) => await askOnce(question, stop) : null,
    print: (text) => {
      process.stdout.write(`${text}\n`);
    },
    printError: (text) => {
      process.stderr.write(`${text}\n`);
    },
  };
}
