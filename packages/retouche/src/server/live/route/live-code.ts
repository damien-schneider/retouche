import { liveCodeRequestSchema } from "../../../live/live-protocol";
import { errorResponse, jsonResponse } from "../../json-response";
import { type CodeTable, readCodeTableSchema } from "../code/code-table";
import { readLiveJson } from "../live-body";

/** Reads the file `retouche code` wrote: its text, or what importing it gives. */
export type LiveCodeSource = () => Promise<object | string>;

export interface LiveCodeAnswers {
  answer: (request: Request) => Promise<Response>;
}

async function readTable(source: LiveCodeSource): Promise<CodeTable | null> {
  try {
    return readCodeTableSchema.parse(await source());
  } catch (error) {
    console.error(
      "Retouche can't show code: the file `retouche code` writes at build time can't be read.",
      error
    );
    return null;
  }
}

/** Answers the page with the code behind the stamps it names, and nothing else of the table. */
export function liveCode(source: LiveCodeSource): LiveCodeAnswers {
  let table: Promise<CodeTable | null> | null = null;
  const currentTable = async (): Promise<CodeTable | null> => {
    table ??= readTable(source);
    const read = await table;
    if (read === null) {
      table = null;
    }
    return read;
  };
  return {
    answer: async (request) => {
      const asked = await readLiveJson(request, liveCodeRequestSchema);
      if (!asked.ok) {
        return errorResponse(asked.error, asked.status);
      }
      const current = await currentTable();
      return current === null
        ? errorResponse("The code can't be read.", 500)
        : jsonResponse({
            places: asked.value.stamps.map((stamp) =>
              stamp === null ? null : (current.places[stamp] ?? null)
            ),
          });
    },
  };
}
