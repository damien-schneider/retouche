import { presence } from "../motion/presence";
import { CheckIcon } from "../shell/icons";
import type { OpenFace } from "./toolbar";

function FindingCount({ count }: { count: number }) {
  if (count === 0) {
    return (
      <span className="dt-count" data-tone="clean">
        <CheckIcon />
      </span>
    );
  }
  return (
    <span className="dt-count">
      <span key={count} ref={presence}>
        {count}
      </span>
    </span>
  );
}

export function findingsFace({
  findings,
  hasConfigError,
}: {
  findings: number;
  hasConfigError: boolean;
}): OpenFace {
  if (hasConfigError) {
    return { face: <span className="dt-open-label">Config error</span> };
  }
  return {
    face: <FindingCount count={findings} />,
    name: `Open Retouche: ${findings === 0 ? "nothing" : findings} to review`,
  };
}
