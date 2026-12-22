import type { VoiceAnalysisRun, VoiceUsage } from "../../../../protocol";

type UsageField = keyof VoiceUsage;
type Shown = Record<UsageField, string | null>;

const COMPACT = new Intl.NumberFormat(undefined, { notation: "compact" });
const DOLLARS = new Intl.NumberFormat(undefined, {
  currency: "USD",
  maximumSignificantDigits: 2,
  style: "currency",
});
const FORMATS: Record<UsageField, Intl.NumberFormat> = {
  cachedTokens: COMPACT,
  costUsd: DOLLARS,
  inputTokens: COMPACT,
  outputTokens: COMPACT,
};
const ZERO = COMPACT.format(0);

function shownOf(read: (field: UsageField) => string | null): Shown {
  return {
    cachedTokens: read("cachedTokens"),
    costUsd: read("costUsd"),
    inputTokens: read("inputTokens"),
    outputTokens: read("outputTokens"),
  };
}

function lastRunOf(usage: VoiceUsage | null): Shown {
  return shownOf((field) => {
    const value = usage?.[field] ?? null;
    return value === null ? null : FORMATS[field].format(value);
  });
}

function sessionOf(runs: VoiceAnalysisRun[]): Shown {
  return shownOf((field) => {
    const reported = runs.flatMap(({ usage }) => {
      const value = usage?.[field] ?? null;
      return value === null ? [] : [value];
    });
    if (reported.length === 0) {
      return null;
    }
    const total = FORMATS[field].format(reported.reduce((sum, n) => sum + n));
    return reported.length < runs.length ? `${total}+` : total;
  });
}

function inputOf({ cachedTokens, inputTokens }: Shown): string | null {
  if (inputTokens === null) {
    return cachedTokens === null ? null : `${cachedTokens} tokens cached`;
  }
  const cached =
    cachedTokens === null || cachedTokens === ZERO
      ? ""
      : ` (${cachedTokens} cached)`;
  return `${inputTokens} tokens in${cached}`;
}

function partsOf(shown: Shown): string[] {
  const { costUsd, outputTokens } = shown;
  return [
    inputOf(shown),
    outputTokens === null ? null : `${outputTokens} out`,
    costUsd,
  ].filter((part) => part !== null);
}

// One count for the run line: what the last run read and wrote.
export function runTokens(usage: VoiceUsage | null): string | null {
  const counted = [usage?.inputTokens ?? null, usage?.outputTokens ?? null];
  const reported = counted.filter((count) => count !== null);
  return reported.length === 0
    ? null
    : `${COMPACT.format(reported.reduce((sum, count) => sum + count))} tokens`;
}

export function RunUsage({ runs }: { runs: VoiceAnalysisRun[] }) {
  const last = runs.at(-1);
  if (last === undefined) {
    return null;
  }
  const lastParts = partsOf(lastRunOf(last.usage));
  const sessionParts = runs.length > 1 ? partsOf(sessionOf(runs)) : [];
  const isLabelled = sessionParts.length > 0;
  return (
    <>
      {lastParts.length === 0 ? (
        <span className="dt-voice-usage-line">
          {last.agent.name} doesn’t report its token usage
        </span>
      ) : (
        <span className="dt-voice-usage-line">
          {isLabelled && "Last run: "}
          {lastParts.join(" · ")}
        </span>
      )}
      {isLabelled && (
        <span className="dt-voice-usage-line">
          Session: {sessionParts.join(" · ")}
        </span>
      )}
    </>
  );
}
