import { Popover } from "@base-ui/react/popover";
import { type RefObject, use, useId, useRef, useState } from "react";

import type { CatalogAgent } from "../../../../../protocol";
import { PlusIcon } from "../../../../shell/icons";
import { PopupContainer } from "../../../../shell/portal/overlay-root";
import { CopyButton } from "../../../feedback/feedback-card";
import type { ReviewCopy } from "../../../feedback/use-review-copy";

export const CATALOG_NAME = "Agents you can install";
export const COPY_INSTALL_NAME = "Copy install command";
export const CATALOG_SEARCH_NAME = "Search agents";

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

// Every word typed must appear in the agent's name or in what it says it is.
function mentionsEvery(entry: CatalogAgent, query: string): boolean {
  const text = `${entry.name} ${entry.description}`.toLocaleLowerCase();
  return query
    .trim()
    .toLocaleLowerCase()
    .split(/\s+/u)
    .every((word) => text.includes(word));
}

function CatalogEntries({
  copier,
  entries,
  listId,
}: {
  copier: ReviewCopy;
  entries: CatalogAgent[];
  listId: string;
}) {
  return (
    <ul aria-label={CATALOG_NAME} id={listId}>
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
  );
}

function CatalogList({
  copier,
  entries,
  searchRef,
}: {
  copier: ReviewCopy;
  entries: CatalogAgent[];
  searchRef: RefObject<HTMLInputElement | null>;
}) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const found = entries.filter((entry) => mentionsEvery(entry, query));
  return (
    <div className="dt-voice-catalog">
      <input
        aria-controls={listId}
        aria-label={CATALOG_SEARCH_NAME}
        autoComplete="off"
        className="dt-voice-key-input dt-voice-catalog-search"
        onChange={(event) => {
          setQuery(event.target.value);
        }}
        placeholder={CATALOG_SEARCH_NAME}
        ref={searchRef}
        spellCheck={false}
        type="search"
        value={query}
      />
      <p className="dt-voice-hint">Once installed, they show up in Agent.</p>
      {found.length > 0 ? (
        <CatalogEntries copier={copier} entries={found} listId={listId} />
      ) : (
        <p className="dt-voice-hint" role="status">
          No agent matches “{query.trim()}”.
        </p>
      )}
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
  const searchRef = useRef<HTMLInputElement>(null);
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
            initialFocus={searchRef}
          >
            <CatalogList
              copier={copier}
              entries={entries}
              searchRef={searchRef}
            />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
