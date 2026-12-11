import { modelIdentity } from "./model-name";
import { ProviderLogo } from "./provider-logo";

export function ModelTag({ agentId, id }: { agentId: string; id: string }) {
  const { lab, name } = modelIdentity(id, id, agentId);
  return (
    <span className="dt-model-tag">
      {lab !== undefined && <ProviderLogo lab={lab} />}
      {name}
    </span>
  );
}
