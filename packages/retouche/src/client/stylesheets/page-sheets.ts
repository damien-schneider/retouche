export interface StyleRule {
  selector: string;
  style: CSSStyleDeclaration;
}

interface CachedIndex<Index> {
  index: Index;
  last: CSSRule | null;
  ruleCount: number;
}

// Tailwind escapes the & of a class such as `[&_svg]:size-4`.
const NESTING = /(?<!\\)&/g;

function readableRules(sheet: CSSStyleSheet): CSSRuleList | null {
  try {
    return sheet.cssRules;
  } catch {
    // The browser refuses the rules of a stylesheet from another origin.
    return null;
  }
}

function withImports(sheet: CSSStyleSheet): CSSStyleSheet[] {
  const imported: CSSStyleSheet[] = [];
  for (const rule of readableRules(sheet) ?? []) {
    if (rule instanceof CSSImportRule) {
      imported.push(...(rule.styleSheet ? withImports(rule.styleSheet) : []));
    } else if (!(rule instanceof CSSLayerStatementRule)) {
      // CSS only reads an @import written before every other rule.
      break;
    }
  }
  return [...imported, sheet];
}

function pageSheets(): CSSStyleSheet[] {
  // jsdom has no adopted stylesheets.
  const adopted =
    "adoptedStyleSheets" in document ? document.adoptedStyleSheets : [];
  return [...document.styleSheets, ...adopted].flatMap(withImports);
}

function nestedSelector(selector: string, parent: string | null): string {
  if (parent === null) {
    return selector;
  }
  const scope = parent.includes(",") ? `:is(${parent})` : parent;
  const nested = selector.replaceAll(NESTING, () => scope);
  return nested === selector ? `${scope} :is(${selector})` : nested;
}

function declarationsOf(rule: CSSRule): CSSStyleDeclaration | null {
  return "style" in rule && rule.style instanceof CSSStyleDeclaration
    ? rule.style
    : null;
}

function* styleRules(
  rules: CSSRuleList,
  parent: string | null = null
): Generator<StyleRule> {
  for (const rule of rules) {
    const selector =
      rule instanceof CSSStyleRule
        ? nestedSelector(rule.selectorText, parent)
        : parent;
    const style = declarationsOf(rule);
    if (selector !== null && style !== null) {
      yield { selector, style };
    }
    if (rule instanceof CSSGroupingRule || rule instanceof CSSStyleRule) {
      yield* styleRules(rule.cssRules, selector);
    }
  }
}

export function sheetIndexer<Index>(
  unreadable: Index,
  build: (rules: Iterable<StyleRule>) => Index
): () => Index[] {
  const known = new WeakMap<CSSStyleSheet, CachedIndex<Index>>();
  const indexOf = (sheet: CSSStyleSheet): Index => {
    const rules = readableRules(sheet);
    if (!rules) {
      return unreadable;
    }
    const ruleCount = rules.length;
    // replaceSync can swap every rule of a sheet for as many new ones.
    const last = rules.item(ruleCount - 1);
    const cached = known.get(sheet);
    if (cached?.ruleCount === ruleCount && cached.last === last) {
      return cached.index;
    }
    const index = build(styleRules(rules));
    known.set(sheet, { index, last, ruleCount });
    return index;
  };
  return () => pageSheets().map(indexOf);
}
