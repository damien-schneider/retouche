// Ported from control-ui's model-name: reads who made a model and how people write its name.

export interface ModelIdentity {
  // Who made the model, as a key of PROVIDER_MARKS; the host when the maker can't be read.
  lab: string | undefined;
  // The model as people write it: `claude-opus-4-5-20251101` → `Claude Opus 4.5`.
  name: string;
}

const DATE_SUFFIX = /-(?:\d{8}|\d{4}-\d{2}-\d{2}|latest)$/u;
const OPENAI_REASONER = /^o\d/u;
const TWO_DIGITS = /^\d{1,2}$/u;
const SIZE_WORD = /^\d+(?:\.\d+)?[bkm]$/u;
const SERIES_WORD = /^[a-z]\d+[a-z]?$/u;

const CASING = new Map(
  Object.entries({
    deepseek: "DeepSeek",
    glm: "GLM",
    gpt: "GPT",
    oss: "OSS",
    qwq: "QwQ",
    vl: "VL",
  } satisfies Record<string, string>)
);

const OPENAI_LOWERCASE = new Set(["mini", "nano"]);

const FAMILY_LABS = new Map(
  Object.entries({
    chatgpt: "openai",
    claude: "anthropic",
    codestral: "mistral",
    codex: "openai",
    command: "cohere",
    deepseek: "deepseek",
    devstral: "mistral",
    doubao: "bytedance",
    gemini: "google",
    gemma: "google",
    glm: "zai",
    gpt: "openai",
    grok: "xai",
    haiku: "anthropic",
    kimi: "moonshot",
    llama: "meta",
    magistral: "mistral",
    minimax: "minimax",
    ministral: "mistral",
    mistral: "mistral",
    mixtral: "mistral",
    nemotron: "nvidia",
    nova: "amazon",
    opus: "anthropic",
    phi: "microsoft",
    pixtral: "mistral",
    qwen: "qwen",
    qwq: "qwen",
    sonar: "perplexity",
    sonnet: "anthropic",
  } satisfies Record<string, string>)
);

const PROVIDER_LABS = new Map(
  Object.entries({
    alibaba: "qwen",
    "amazon-bedrock": "amazon",
    aws: "amazon",
    bedrock: "amazon",
    "bytedance-seed": "bytedance",
    "deepseek-ai": "deepseek",
    "fireworks-ai": "fireworks",
    "google-vertex": "google",
    "meta-llama": "meta",
    mistralai: "mistral",
    moonshotai: "moonshot",
    "together-ai": "together",
    togetherai: "together",
    vertex: "google",
    "x-ai": "xai",
    "z-ai": "zai",
    zhipu: "zai",
    zhipuai: "zai",
  } satisfies Record<string, string>)
);

const HOSTS = new Set([
  "cerebras",
  "fireworks",
  "groq",
  "ollama",
  "openrouter",
  "together",
]);

function labOfProvider(provider: string): string {
  const key = (provider.split(".")[0] ?? provider)
    .replace(/^~/u, "")
    .toLowerCase();
  return PROVIDER_LABS.get(key) ?? key;
}

// A route like `openrouter/meta-llama/…` names its host first: the maker is the last non-host.
function labOfRoute(route: string[]): string | undefined {
  const labs = route.map(labOfProvider);
  return labs.findLast((lab) => !HOSTS.has(lab)) ?? labs[0];
}

function labOfFamily(word: string | undefined): string | undefined {
  if (word === undefined) {
    return undefined;
  }
  return OPENAI_REASONER.test(word)
    ? "openai"
    : FAMILY_LABS.get(word.replace(/\d.*$/u, ""));
}

function modelWords(model: string): string[] {
  return model
    .toLowerCase()
    .replace(/:.*$/u, "")
    .replace(DATE_SUFFIX, "")
    .split(/[-_\s]+/u)
    .filter(Boolean);
}

// Ids spell a version's dot as a dash: `4`, `5` is version 4.5.
function joinVersions(words: string[]): string[] {
  const joined: string[] = [];
  for (const word of words) {
    const previous = joined.at(-1);
    if (
      previous !== undefined &&
      TWO_DIGITS.test(previous) &&
      TWO_DIGITS.test(word)
    ) {
      joined[joined.length - 1] = `${previous}.${word}`;
    } else {
      joined.push(word);
    }
  }
  return joined;
}

function casing(word: string): string {
  const known = CASING.get(word);
  if (known !== undefined) {
    return known;
  }
  if (SIZE_WORD.test(word) || SERIES_WORD.test(word)) {
    return word.toUpperCase();
  }
  return `${word.charAt(0).toUpperCase()}${word.slice(1)}`;
}

function nameOfWords(words: string[]): string {
  if (OPENAI_REASONER.test(words[0] ?? "")) {
    return words.join("-");
  }
  const joined = joinVersions(words);
  const [first, version, ...rest] = joined;
  if (first === "gpt" && version !== undefined) {
    return [
      `GPT-${version}`,
      ...rest.map((word) => (OPENAI_LOWERCASE.has(word) ? word : casing(word))),
    ].join(" ");
  }
  return joined.map(casing).join(" ");
}

// An agent's own name for a model, like "Default (recommended)", stays as it wrote it;
// an id like `anthropic/claude-opus-4-5` reads as the model's name.
function readableName(name: string): string {
  return /\s/u.test(name)
    ? name
    : nameOfWords(modelWords(name.split("/").at(-1) ?? name));
}

// Agents that run one maker's models only: their bare names, like "Default (recommended)", still get its logo.
const AGENT_MAKERS = new Map(
  Object.entries({
    claude: "anthropic",
    codex: "openai",
  } satisfies Record<string, string>)
);

export function modelIdentity(
  id: string,
  name: string,
  agentId: string
): ModelIdentity {
  const segments = id.split("/");
  const words = modelWords(segments.at(-1) ?? id);
  return {
    lab:
      labOfFamily(words[0]) ??
      labOfRoute(segments.slice(0, -1)) ??
      AGENT_MAKERS.get(agentId),
    name: readableName(name),
  };
}
