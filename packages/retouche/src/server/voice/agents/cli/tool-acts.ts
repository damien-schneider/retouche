import type { ToolAct } from "../../../../voice/analysis-wire";

const COMMAND_ACTS: [RegExp, ToolAct][] = [
  [/^(?:rg|grep|egrep|ag|find|fd|git grep)\b/u, "search"],
  [
    /^(?:cat|sed|head|tail|less|nl|wc|ls|tree|stat|file|git (?:show|log|diff))\b/u,
    "read",
  ],
  [/^(?:curl|wget)\b/u, "fetch"],
];

const NAME_ACTS: [RegExp, ToolAct][] = [
  [/web|fetch|url|browse/iu, "fetch"],
  [/search|grep|glob|find/iu, "search"],
  [/edit|write|replace|patch|create|delete|move|mkdir|notebook/iu, "edit"],
  [/read|view|stat|list|^ls$|^cat$/iu, "read"],
  [/bash|exec|command|shell|run|terminal/iu, "run"],
  [/think|todo|plan/iu, "think"],
];

function firstAct(
  acts: [RegExp, ToolAct][],
  text: string,
  otherwise: ToolAct
): ToolAct {
  return acts.find(([pattern]) => pattern.test(text))?.[1] ?? otherwise;
}

export function commandAct(command: string): ToolAct {
  return firstAct(COMMAND_ACTS, command.trim(), "run");
}

export function namedAct(name: string, command?: string): ToolAct {
  return command !== undefined && command.trim() !== ""
    ? commandAct(command)
    : firstAct(NAME_ACTS, name, "other");
}
