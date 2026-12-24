import { CornerDrawing } from "./corner-drawing";
import { placementOf, wantOf } from "./corner-text";
import type { CornerFinding } from "./measure/measure-corners";

export function FitDrawing({ finding }: { finding: CornerFinding }) {
  const { misfit } = finding;
  return (
    <div className="dt-corner-figure">
      <CornerDrawing
        misfit={misfit}
        summary={`${placementOf(finding)}, ${wantOf(finding)}`}
      />
      {misfit.profile && (
        <p className="dt-diff-note">
          {misfit.profile.inner} in a {misfit.profile.outer} corner
        </p>
      )}
    </div>
  );
}
