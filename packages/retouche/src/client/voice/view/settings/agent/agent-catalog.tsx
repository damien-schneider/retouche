import { Popover } from "@base-ui/react/popover";
import { use } from "react";

import type { CatalogAgent } from "../../../../../protocol";
import { PlusIcon } from "../../../../shell/icons";
import { PopupContainer } from "../../../../shell/portal/overlay-root";
import { CopyButton } from "../../../feedback/feedback-card";
import type { ReviewCopy } from "../../../feedback/use-review-copy";

export const CATALOG_NAME = "Agents you can install";
export const COPY_INSTALL_NAME = "Copy install command";

const CATALOG_GAP = 6;
const CATALOG_EDGE_MARGIN = 8;

export function InstallCommand({
  copier,
  entry,
}: {
  copier: ReviewCopy;
  entry: CatalogAgent;
}) {
  const { install, url } = entry;
  if (install !== null) {
    return (
      <span className="dt-voice-hint dt-voice-install">
        <code>{install}</code>
        <CopyButton
          copier={copier}
          label={`${COPY_INSTALL_NAME} for ${entry.name}`}
          request={{ format: () => install, items: [], key: entry.id }}
          variant="icon"
        />
      </span>
    );
  }
  return url === null ? null : (
    <span className="dt-voice-hint">
      <a href={url} rel="noreferrer" target="_blank">
        How to install {entry.name}
      </a>
    </span>
  );
}

function CatalogList({
  copier,
  entries,
}: {
  copier: ReviewCopy;
  entries: CatalogAgent[];
}) {
  return (
    <div className="dt-voice-catalog">
      <p className="dt-voice-hint">Once installed, they show up in Agent.</p>
      <ul aria-label={CATALOG_NAME}>
        {entries.map((entry) => (
          <li key={entry.id}>
            <span className="dt-voice-catalog-name">{entry.name}</span>
            {entry.description !== "" && (
              <span className="dt-voice-hint">{entry.description}</span>
            )}
            <InstallCommand copier={copier} entry={entry} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CatalogButton({
  copier,
  entries,
}: {
  copier: ReviewCopy;
  entries: CatalogAgent[];
}) {
  const container = use(PopupContainer);
  return (
    <Popover.Root modal={false}>
      <Popover.Trigger
        aria-label={CATALOG_NAME}
        className="dt-voice-catalog-button"
        title={CATALOG_NAME}
        type="button"
      >
        <PlusIcon />
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Positioner
          align="end"
          collisionPadding={CATALOG_EDGE_MARGIN}
          sideOffset={CATALOG_GAP}
        >
          <Popover.Popup
            aria-label={CATALOG_NAME}
            className="dt-popover dt-voice-catalog-popup"
          >
            <CatalogList copier={copier} entries={entries} />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
