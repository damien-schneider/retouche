import type { types as t } from "@babel/core";
import { parse, type ParserPlugin } from "@babel/parser";

import { STAMP_ATTRIBUTE } from "./stamp";

const HOST_NAME = /^[a-z]/u;
const COMPONENT_NAME = /^\p{Lu}/u;
const COMPONENT_WRAPPERS = new Set(["forwardRef", "memo"]);

const SHARED_SYNTAX: ParserPlugin[] = [
  "jsx",
  "decorators-legacy",
  "decoratorAutoAccessors",
  "explicitResourceManagement",
];

export interface HostElement {
  column: number;
  component: string | null;
  end: number;
  hasStamp: boolean;
  /** Right after the tag name and its type arguments. */
  insertAt: number;
  line: number;
  start: number;
  tag: string;
}

interface Visit {
  /** The variable the node is assigned to, or null. */
  binding: string | null;
  component: string | null;
  node: t.Node;
}

function parseProgram(code: string, fileName: string): t.Program | null {
  try {
    return parse(code, {
      attachComment: false,
      // What the bundler accepts and Babel only frowns at, like a name declared twice.
      errorRecovery: true,
      plugins: [
        ...SHARED_SYNTAX,
        fileName.endsWith(".tsx") ? "typescript" : "flow",
      ],
      sourceType: "module",
    }).program;
  } catch (error) {
    if (error instanceof SyntaxError) {
      return null;
    }
    throw error;
  }
}

function isNode(value: unknown): value is t.Node {
  return typeof value === "object" && value !== null && "type" in value;
}

function childNodes(node: t.Node): t.Node[] {
  const fields: unknown[] = Object.values(node);
  return fields.flat().filter(isNode);
}

function calleeName({ callee }: t.CallExpression): string | null {
  const name = callee.type === "MemberExpression" ? callee.property : callee;
  return name.type === "Identifier" ? name.name : null;
}

const TYPED_EXPRESSIONS = new Set<t.Node["type"]>([
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TypeCastExpression",
]);

function bindingBelow({ binding, node }: Visit): string | null {
  if (node.type === "VariableDeclarator") {
    return node.id.type === "Identifier" ? node.id.name : null;
  }
  const isWrapper =
    node.type === "CallExpression" &&
    COMPONENT_WRAPPERS.has(calleeName(node) ?? "");
  return isWrapper || TYPED_EXPRESSIONS.has(node.type) ? binding : null;
}

/** Null when the node is not a function or a class. */
function ownNames({ binding, node }: Visit): (string | null)[] | null {
  if (node.type === "ArrowFunctionExpression") {
    return [binding];
  }
  return node.type === "ClassDeclaration" ||
    node.type === "ClassExpression" ||
    node.type === "FunctionDeclaration" ||
    node.type === "FunctionExpression"
    ? [node.id?.name ?? null, binding]
    : null;
}

function componentBelow(visit: Visit): string | null {
  const component = ownNames(visit)?.find(
    (name) => name !== null && COMPONENT_NAME.test(name)
  );
  return component ?? visit.component;
}

function hasStampAttribute({ attributes }: t.JSXOpeningElement): boolean {
  return attributes.some(
    (attribute) =>
      attribute.type === "JSXAttribute" &&
      attribute.name.name === STAMP_ATTRIBUTE
  );
}

function hostElement({ component, node }: Visit): HostElement | null {
  if (node.type !== "JSXElement") {
    return null;
  }
  const { openingElement } = node;
  const { name } = openingElement;
  // <this /> renders whatever `this` is.
  const isHost =
    name.type === "JSXIdentifier" &&
    HOST_NAME.test(name.name) &&
    name.name !== "this";
  if (!isHost) {
    return null;
  }
  const typeArguments =
    openingElement.typeParameters ?? openingElement.typeArguments;
  const { end, loc, start } = node;
  const insertAt = (typeArguments ?? name).end;
  if (
    end === null ||
    end === undefined ||
    insertAt === null ||
    insertAt === undefined ||
    !loc ||
    start === null ||
    start === undefined
  ) {
    throw new Error(`Babel gave <${name.name}> no position.`);
  }
  return {
    column: loc.start.column,
    component,
    end,
    hasStamp: hasStampAttribute(openingElement),
    insertAt,
    line: loc.start.line,
    start,
    tag: name.name,
  };
}

/**
 * Every host element in source order, or null when the file does not parse. A stamp's index is a
 * position in this list, so the build and the lookup must both read it here.
 */
export function hostElements(
  code: string,
  fileName: string
): HostElement[] | null {
  const program = parseProgram(code, fileName);
  if (program === null) {
    return null;
  }
  const elements: HostElement[] = [];
  // A list, not recursion: a generated file can nest deeper than the call stack.
  const pending: Visit[] = [{ binding: null, component: null, node: program }];
  for (let visit = pending.pop(); visit; visit = pending.pop()) {
    const element = hostElement(visit);
    if (element !== null) {
      elements.push(element);
    }
    const binding = bindingBelow(visit);
    const component = componentBelow(visit);
    for (const node of childNodes(visit.node)) {
      pending.push({ binding, component, node });
    }
  }
  return elements.toSorted((one, other) => one.start - other.start);
}
