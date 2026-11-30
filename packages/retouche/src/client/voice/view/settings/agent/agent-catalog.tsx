import { useId, useRef, useState } from "react";

import type { CatalogAgent, ListedAgent } from "../../../../../protocol";
import { glideIn } from "../../../../motion/height-glide";
import { ChevronDownIcon } from "../../../../shell/icons";
import { CopyButton } from "../../../feedback/feedback-card";
import type { ReviewCopy } from "../../../feedback/use-review-copy";

export const CATALOG_NAME = "Agents you can install";
export const COPY_INSTALL_NAME = "Copy install command";

function InstallCommand({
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

export function AdapterHint({
  agent,
  copier,
  entry,
}: {
  agent: ListedAgent;
  copier: ReviewCopy;
  entry: CatalogAgent;
}) {
  return (
    <div className="dt-voice-adapter">
      <p className="dt-voice-hint">
        Install {entry.name} to choose {agent.name}’s model and effort here.
      </p>
      <InstallCommand copier={copier} entry={entry} />
    </div>
  );
}

function CatalogList({
  copier,
  entries,
  id,
}: {
  copier: ReviewCopy;
  entries: CatalogAgent[];
  id: string;
}) {
  return (
    <div className="dt-voice-fold-body dt-voice-catalog" id={id}>
      <p className="dt-voice-hint">Once installed, they show up here.</p>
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

export function CatalogFold({
  copier,
  entries,
}: {
  copier: ReviewCopy;
  entries: CatalogAgent[];
}) {
  const bodyId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div className="dt-voice-fold" data-open={isOpen} ref={ref}>
      <button
        aria-controls={bodyId}
        aria-expanded={isOpen}
        className="dt-voice-link dt-voice-fold-toggle"
        onClick={() => {
          glideIn(ref, () => {
            setIsOpen(!isOpen);
          });
        }}
        type="button"
      >
        <span>{CATALOG_NAME}</span>
        <ChevronDownIcon />
      </button>
      {isOpen && <CatalogList copier={copier} entries={entries} id={bodyId} />}
    </div>
  );
}
