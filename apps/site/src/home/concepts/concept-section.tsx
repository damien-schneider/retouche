import { useTransform } from "motion/react";
import * as m from "motion/react-m";
import { type ComponentType, type ReactNode, use, useRef } from "react";

import { Heading } from "../../ui/heading";
import { Text } from "../../ui/text";
import { type SectionDetail, SectionIntro } from "../sections/section-intro";
import {
  RETOUCH_AT,
  RowProgress,
  useRetouched,
  useRowProgress,
} from "./scroll-reveal";

const RETOUCH_BLUR_SPAN = 0.08;

export interface Concept {
  art: ReactNode;
  description: string;
  id: string;
  override?: ComponentType<{ children: string }>;
  title: string;
}

export interface ConceptGroup {
  concepts: readonly Concept[];
  details: readonly SectionDetail[];
  heading: string;
  id: string;
  kicker: string;
  lead: string;
}

export function ConceptSection({ group }: { group: ConceptGroup }) {
  return (
    <section
      aria-labelledby={`${group.id}-title`}
      className="grid scroll-mt-6 gap-14 px-6 py-24 @3xl:px-10 @5xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] @5xl:gap-[88px] @6xl:px-16 @6xl:py-[110px]"
      id={group.id}
    >
      <div className="@5xl:sticky @5xl:top-16 @5xl:self-start">
        <SectionIntro
          details={group.details}
          id={group.id}
          kicker={group.kicker}
          lede={group.lead}
          title={group.heading}
        />
      </div>
      <ul className="bg-card shadow-float flex flex-col self-start rounded-3xl px-6 @xl:px-8">
        {group.concepts.map((concept) => (
          <ConceptRow concept={concept} key={concept.id} />
        ))}
      </ul>
    </section>
  );
}

function ConceptRow({ concept }: { concept: Concept }) {
  const row = useRef<HTMLLIElement>(null);
  const progress = useRowProgress(row);
  return (
    <li
      className="border-line grid scroll-mt-28 gap-5 border-t py-7 first:border-t-0 @xl:grid-cols-[minmax(0,1fr)_auto] @xl:items-center @xl:gap-8"
      id={concept.id}
      ref={row}
    >
      <RowProgress value={progress}>
        <div className="flex min-h-14 flex-col justify-center gap-1">
          {concept.override ? (
            <RetouchableTitle
              Override={concept.override}
              title={concept.title}
            />
          ) : (
            <Heading level={3}>{concept.title}</Heading>
          )}
          <Text size="small" tone="muted">
            {concept.description}
          </Text>
        </div>
        <div aria-hidden="true" className="flex select-none @xl:justify-end">
          {concept.art}
        </div>
      </RowProgress>
    </li>
  );
}

function RetouchableTitle({
  Override,
  title,
}: {
  Override: ComponentType<{ children: string }>;
  title: string;
}) {
  const progress = use(RowProgress);
  const retouched = useRetouched();
  const filter = useTransform(
    progress,
    [
      RETOUCH_AT - RETOUCH_BLUR_SPAN,
      RETOUCH_AT,
      RETOUCH_AT + RETOUCH_BLUR_SPAN,
    ],
    ["blur(0px)", "blur(4px)", "blur(0px)"]
  );
  return (
    <m.div className="self-start" data-reveal="retouch" style={{ filter }}>
      {retouched ? (
        <Override>{title}</Override>
      ) : (
        <Heading level={3}>{title}</Heading>
      )}
    </m.div>
  );
}
