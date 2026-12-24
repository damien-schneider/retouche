import { isServerFrame } from "../../../protocol";
import { readSourceFile } from "../../code/mapped/mapped-source";
import type { OverrideInstance } from "../../fiber/scan-overrides";
import {
  type InstanceSites,
  locateSites,
  type SiteState,
} from "../../inspector/use-instance-sites";
import type { RenderReport } from "../../renders/record/render-changes";
import { renderReportOf } from "../../renders/record/render-recorder";
import {
  readTypography,
  rendersText,
  type TypeReading,
} from "../element/element-typography";
import {
  componentOf,
  type ElementSites,
  locatedSites,
  type SiteLocation,
  storeSites,
} from "../element/located-sites";

export interface ElementContext {
  classes: string[];
  component: string | null;
  override: { component: string; labels: string[] } | null;
  page: string;
  renders: RenderReport | null;
  tag: string;
  text: string;
  typography: TypeReading[];
}

const EXCERPT_LENGTH = 48;
const WHITESPACE = /\s+/g;

export function innermostInstance(
  element: Element,
  instances: OverrideInstance[]
): OverrideInstance | null {
  let innermost: OverrideInstance | null = null;
  for (const candidate of instances) {
    const holds = candidate.node?.contains(element) ?? false;
    const isDeeper =
      !innermost?.node || innermost.node.contains(candidate.node);
    if (holds && isDeeper) {
      innermost = candidate;
    }
  }
  return innermost;
}

const settling = new WeakMap<Element, Promise<void>>();

function excerptOf(element: Element): string {
  const text = element.textContent.replaceAll(WHITESPACE, " ").trim();
  return text.length > EXCERPT_LENGTH
    ? `${text.slice(0, EXCERPT_LENGTH - 1).trimEnd()}…`
    : text;
}

export function contextOf(
  element: Element,
  instances: OverrideInstance[]
): ElementContext {
  const instance = innermostInstance(element, instances);
  return {
    classes: [...element.classList],
    component: componentOf(element),
    override: instance && {
      component: instance.component,
      labels: instance.overrides.map(({ label }) => label),
    },
    page: window.location.pathname,
    renders: renderReportOf(element),
    tag: element.localName,
    text: excerptOf(element),
    typography: rendersText(element) ? readTypography(element) : [],
  };
}

function requestLocation(site: SiteState): SiteLocation | null {
  if (site.kind !== "found" || isServerFrame(site.request.fileName)) {
    return null;
  }
  return { file: null, line: site.request.line, path: site.request.fileName };
}

async function resolveLocation(site: SiteState): Promise<SiteLocation | null> {
  if (site.kind !== "found") {
    return null;
  }
  try {
    const file = await readSourceFile(site.request);
    return { file, line: file.line ?? site.request.line, path: file.path };
  } catch {
    return requestLocation(site);
  }
}

async function settle(
  element: Element,
  components: readonly string[]
): Promise<void> {
  let sites: InstanceSites;
  try {
    sites = await locateSites(element, components);
  } catch {
    settling.delete(element);
    return;
  }
  const { componentName } = sites;
  storeSites(element, {
    callSite: requestLocation(sites.callSite),
    component: requestLocation(sites.component),
    componentName,
  });
  const [callSite, component] = await Promise.all([
    resolveLocation(sites.callSite),
    resolveLocation(sites.component),
  ]);
  storeSites(element, { callSite, component, componentName });
}

export function locate(element: Element, components: readonly string[]): void {
  if (!settling.has(element)) {
    settling.set(element, settle(element, components));
  }
}

// A copy made before the aim rests would otherwise leave out where the element is written.
export async function sitesOf(
  element: Element,
  components: readonly string[]
): Promise<ElementSites | null> {
  locate(element, components);
  await settling.get(element);
  return locatedSites(element);
}
