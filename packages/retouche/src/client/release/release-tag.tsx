import { RETOUCHE_PACKAGE, RETOUCHE_VERSION } from "../../protocol";
import { PromptButton } from "../shell/prompt-button";

const RELEASE_NOTES_URL =
  "https://github.com/damien-schneider/retouche/releases/tag/v";

function updatePrompt(update: string): string {
  return [
    `Update the ${RETOUCHE_PACKAGE} dev dependency of this app from ${RETOUCHE_VERSION} to ${update}, with the package manager its lockfile belongs to.`,
    `Read the release notes at ${RELEASE_NOTES_URL}${update} and apply any setup change they list.`,
    "Then restart the dev server so it runs the new version.",
  ].join(" ");
}

export function ReleaseTag({ update }: { update: string | null }) {
  return (
    <span className="dt-crumb-tools">
      {update === null ? (
        <span className="dt-version">
          <span className="dt-sr-only">Retouche </span>v{RETOUCHE_VERSION}
        </span>
      ) : (
        <PromptButton
          text={updatePrompt(update)}
          title={`Copy a prompt for your agent: update Retouche from ${RETOUCHE_VERSION} to ${update}`}
        >
          Update to {update}
        </PromptButton>
      )}
    </span>
  );
}
