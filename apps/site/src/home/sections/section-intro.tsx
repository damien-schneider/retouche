import { Heading } from "../../ui/heading";
import { Text } from "../../ui/text";

export interface SectionDetail {
  body: string;
  title: string;
}

/** A feature section's lead: kicker, statement, lede, and two details. */
export function SectionIntro({
  details,
  id,
  kicker,
  lede,
  title,
}: {
  details?: readonly SectionDetail[];
  id: string;
  kicker: string;
  lede: string;
  title: string;
}) {
  return (
    <div className="flex flex-col">
      <p className="text-ink flex items-center gap-2.5 text-[15px]/6 font-medium tracking-[-0.01em]">
        <span aria-hidden="true" className="bg-brand size-[9px] rounded-full" />
        {kicker}
      </p>
      <Heading className="mt-5" id={`${id}-title`} size="section">
        {title}
      </Heading>
      <div className="mt-6">
        <Text size="lede">{lede}</Text>
      </div>
      {details && (
        <ul className="mt-10 grid gap-6 @xl:grid-cols-2 @xl:gap-8">
          {details.map((detail) => (
            <li className="flex flex-col gap-1" key={detail.title}>
              <Heading level={3}>{detail.title}</Heading>
              <Text size="small" tone="muted">
                {detail.body}
              </Text>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
