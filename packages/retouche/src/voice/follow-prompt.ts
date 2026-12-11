import type { FollowSetup } from "../protocol";

export const FOLLOW_TOOL = "next_feedback";

/** The one tool `retouche apply` gives its agent, to say how each card went. */
export const REPORT_TOOL = "report_feedback";

export const FOLLOW_PROMPT = "follow";

const GOAL =
  "Follow my Retouche voice sessions and make each change I ask for while I talk.";

const UNTIL_TOLD =
  "Each reply says what it needs: a change to make, one to adjust, or one to undo. Make only that change, nothing beyond it. When a session ends, keep waiting for the next one. Stop only when a reply tells you to.";

export function followCommand(setup: FollowSetup): string {
  return `${setup.command} next --project ${setup.project}`;
}

function withContext(steps: string[], context: string): string[] {
  const added = context.trim();
  return added === ""
    ? steps
    : [...steps, `On top of these steps, I ask:\n\n${added}`];
}

export function shellFollowPrompt(next: string, context: string): string {
  return withContext(
    [
      GOAL,
      `1. Run \`${next}\` and let it run for up to a minute. It waits for what I say next in my voice session and prints it: a feedback card or my own words, the element I pointed at, its call site and a screenshot.`,
      "2. Do what it asks.",
      `3. Run the command its reply ends with to wait for what comes next. After a card, report it in that same call: \`${next} --applied <id> --note "<what you changed>"\`, \`--skipped\` with the reason when it needs a decision from me, or \`--reverted\` once you've undone a change I took back.`,
      UNTIL_TOLD,
    ],
    context
  ).join("\n\n");
}

export function mcpFollowPrompt(): string {
  return [
    GOAL,
    `1. Call the \`${FOLLOW_TOOL}\` tool. It waits for what I say next in my voice session and returns it: a feedback card or my own words, the element I pointed at, its call site and a screenshot.`,
    "2. Do what it asks.",
    `3. Call \`${FOLLOW_TOOL}\` again to wait for what comes next. After a card, report it in that same call: \`report: { id, outcome: "applied", note: "<what you changed>" }\`, the outcome "skipped" with the reason when it needs a decision from me, or "reverted" once you've undone a change I took back.`,
    UNTIL_TOLD,
  ].join("\n\n");
}
