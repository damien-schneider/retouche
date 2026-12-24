import {
  allowsCorners,
  type CompiledConfig,
} from "../../../rules/find-overrides";
import { nameInConfig } from "../../fiber/watched-component";
import { componentOf } from "../../picker/element/located-sites";
import { paintScan } from "./corner-paint";
import { type MeasuredCorner, measuredCornerOf } from "./measured-corner";

export interface CornerFinding extends MeasuredCorner {
  component: string | null;
  container: string | null;
}

function named(
  corner: MeasuredCorner,
  components: readonly string[]
): CornerFinding {
  return {
    ...corner,
    component: nameInConfig(componentOf(corner.element), components),
    container: nameInConfig(componentOf(corner.outer), components),
  };
}

export function cornerFindingOf(
  element: Element,
  components: readonly string[]
): CornerFinding | null {
  const corner = measuredCornerOf(element);
  return corner && named(corner, components);
}

export function measureCorners(config: CompiledConfig): CornerFinding[] {
  const scan = paintScan();
  return [...document.body.querySelectorAll("*")].flatMap((element) => {
    const corner = measuredCornerOf(element, scan);
    if (!corner) {
      return [];
    }
    const finding = named(corner, config.componentNames);
    return allowsCorners(config, finding.component) ? [] : [finding];
  });
}
