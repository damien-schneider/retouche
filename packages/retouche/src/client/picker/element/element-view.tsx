import { CornerFit } from "../../corners/corner-fit";
import { cornerFindingOf } from "../../corners/measure/measure-corners";
import { CodeSection } from "../../inspector/code-section";
import { useInstanceSites } from "../../inspector/use-instance-sites";
import { presence } from "../../motion/presence";
import { elementTag } from "../../panel/element-names";
import type { DevRouteState } from "../../route/use-dev-route";
import { useComponentName } from "../notes/element-context";
import { ElementRenders } from "./element-renders";
import { ElementTypography, rendersText } from "./element-typography";

export function ElementView({
  components,
  element,
  route,
}: {
  components: readonly string[];
  element: Element;
  route: DevRouteState;
}) {
  const sites = useInstanceSites(element, components);
  const tag = `<${element.localName}>`;
  const owner = useComponentName(element);
  // The corner drawn below is what such an element is inspected for: a note that it has no typography is noise.
  const isCornerOnly =
    !rendersText(element) && cornerFindingOf(element) !== null;
  return (
    <div className="dt-inspector" ref={presence}>
      <header className="dt-inspector-head">
        <h2 tabIndex={-1}>{elementTag(owner, element.localName)}</h2>
        {owner !== null && <span className="dt-chip">{tag}</span>}
      </header>
      {!isCornerOnly && <ElementTypography element={element} />}
      <ElementRenders element={element} />
      <CornerFit
        components={components}
        element={element}
        route={route}
        sites={sites}
      />
      <CodeSection facts={null} isHolding={false} route={route} sites={sites} />
    </div>
  );
}
