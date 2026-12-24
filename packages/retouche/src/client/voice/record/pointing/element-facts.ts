import type { VoiceElement, VoiceSite } from "../../../../protocol";
import {
  componentOf,
  locatedSites,
  type SiteLocation,
} from "../../../picker/notes/element-context";
import type { ElementReading } from "../page-reader";
import { MAX_TEXT_CHARS, roleOf } from "./point-target";

function siteOf(location: SiteLocation | null | undefined): VoiceSite | null {
  return location
    ? {
        absolutePath: location.file?.absolutePath ?? null,
        line: location.line,
        path: location.path,
      }
    : null;
}

export function elementReading(element: Element): ElementReading {
  return {
    ariaLabel: element.getAttribute("aria-label"),
    placeholder: element.getAttribute("placeholder"),
    textContent: element.textContent.slice(0, MAX_TEXT_CHARS),
  };
}

export function elementFacts(element: Element): VoiceElement {
  const sites = locatedSites(element);
  return {
    ...elementReading(element),
    callSite: siteOf(sites?.callSite),
    component: componentOf(element),
    componentSite: siteOf(sites?.component),
    role: roleOf(element),
    tag: element.localName,
  };
}
