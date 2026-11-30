import { z } from "zod";

const TITLE = /"title"\s*:\s*"(?<title>(?:[^"\\]|\\.)*)/g;
const OPEN_ESCAPE = /\\(?:u[\dA-Fa-f]{0,3})?$/;

function decoded(raw: string): string {
  const whole = raw.replace(OPEN_ESCAPE, "");
  try {
    return z.string().parse(JSON.parse(`"${whole}"`));
  } catch {
    return whole;
  }
}

export function draftTitles(answer: string): string[] {
  return [...answer.matchAll(TITLE)]
    .map(({ groups }) => decoded(groups?.title ?? "").trim())
    .filter((title) => title !== "");
}
