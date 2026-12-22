import { subjectClasses } from "../../rules/selector-classes";
import { sheetIndexer, type StyleRule } from "./page-sheets";

interface IndexedSheet {
  byClass: Map<string, StyleRule[]>;
  unkeyed: StyleRule[];
}

type StateStylesOf = (element: Element) => CSSStyleDeclaration[];

const STATE =
  /:(?:hover|focus|focus-visible|active|popover-open|open)(?![\w-])|\[(?:open|aria-(?:selected|current|expanded|pressed|checked)|data-(?:state|selected|highlighted|hover(?:ed)?|focus(?:ed|-visible)?|press(?:ed)?|active|current|open|expanded|checked|popup-open))(?:[~|^$*]?=[^\]]*)?\]/g;
const STARTS_COMPOUND = /^$|[\s>+~(,]$/;

function anyState(_token: string, offset: number, selector: string): string {
  return STARTS_COMPOUND.test(selector.slice(0, offset)) ? "*" : "";
}

function addRule(into: IndexedSheet, rule: StyleRule): void {
  const selector = rule.selector.replaceAll(STATE, anyState);
  if (selector === rule.selector || rule.style.length === 0) {
    return;
  }
  const stated = { selector, style: rule.style };
  const classes = selector.includes(",") ? [] : subjectClasses(selector);
  if (classes.length === 0) {
    into.unkeyed.push(stated);
  }
  for (const className of new Set(classes)) {
    into.byClass.set(className, [
      ...(into.byClass.get(className) ?? []),
      stated,
    ]);
  }
}

const readSheets = sheetIndexer<IndexedSheet>(
  { byClass: new Map(), unkeyed: [] },
  (rules) => {
    const indexed: IndexedSheet = { byClass: new Map(), unkeyed: [] };
    for (const rule of rules) {
      addRule(indexed, rule);
    }
    return indexed;
  }
);

function appliesTo(element: Element, { selector }: StyleRule): boolean {
  try {
    return element.matches(selector);
  } catch {
    return false;
  }
}

export function readStateStyles(): StateStylesOf {
  const sheets = readSheets();
  const unkeyed = sheets.flatMap((sheet) => sheet.unkeyed);
  return (element) => {
    const keyed = [...element.classList].flatMap((className) =>
      sheets.flatMap((sheet) => sheet.byClass.get(className) ?? [])
    );
    return [...new Set([...keyed, ...unkeyed])]
      .filter((rule) => appliesTo(element, rule))
      .map((rule) => rule.style);
  };
}
