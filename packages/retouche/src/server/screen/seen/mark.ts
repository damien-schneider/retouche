import { z } from "zod";

const MARK = /^[\w-]+\.\d+(?:\.[\w-]+)?$/;

/** How far an agent has read. */
export interface Mark {
  /**
   * The last recording there was when the agent came into a conversation late. Until it gets there, it
   * reads that conversation alone. Null from then on: it follows whatever is recorded.
   */
  joinedAt: string | null;
  /** In events. */
  line: number;
  recording: string;
}

export const markSchema = z
  .string()
  .regex(MARK, "--after takes the mark the last look printed")
  .transform((mark): Mark => {
    const [recording = "", line, joinedAt = null] = mark.split(".");
    return { joinedAt, line: Number(line), recording };
  });

/** As `markSchema` reads it back. */
export function markText({ joinedAt, line, recording }: Mark): string {
  return [recording, line, joinedAt].filter((part) => part !== null).join(".");
}
