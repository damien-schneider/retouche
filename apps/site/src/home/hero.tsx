import { useRef } from "react";

import { buttonStyles } from "../ui/button";
import { cn } from "../ui/class-names";
import { Heading } from "../ui/heading";
import { Icon } from "../ui/icon";
import { Text } from "../ui/text";
import { CopyButton, SETUP_PROMPT } from "./copy-prompt";

interface CallSite {
  component: string;
  override: string;
  /** Where the chip sits in the band on a wide page. */
  place: string;
  /** Narrow pages keep the first few, stacked, so none overlap. */
  wide?: true;
}

const CALL_SITES: readonly CallSite[] = [
  {
    component: "Heading",
    override: "font-bold",
    place: "@4xl:top-[16%] @4xl:left-[6%]",
  },
  {
    component: "Heading",
    override: "text-[22px]/7",
    place: "@4xl:top-[42%] @4xl:left-[29%]",
  },
  {
    component: "Text",
    override: "uppercase",
    place: "@4xl:top-[10%] @4xl:left-[48%]",
  },
  {
    component: "Heading",
    override: "font-serif",
    place: "@4xl:top-[13%] @4xl:left-[70%]",
    wide: true,
  },
  {
    component: "Text",
    override: "tracking-wide",
    place: "@4xl:top-[66%] @4xl:left-[17%]",
    wide: true,
  },
  {
    component: "Tile",
    override: "rounded-xl in rounded-lg",
    place: "@4xl:top-[40%] @4xl:left-[75%]",
    wide: true,
  },
  {
    component: "Heading",
    override: "text-brand",
    place: "@4xl:top-[62%] @4xl:left-[57%]",
    wide: true,
  },
];

const AGENT_STEPS = [
  "Installs retouche-dev",
  "Finds your type components",
  "Development only",
] as const;

function CallSiteChip({ index, site }: { index: number; site: CallSite }) {
  return (
    <li
      className={cn(
        "bg-card shadow-float flex h-10 w-fit items-center gap-2.5 rounded-full py-1 pr-4 pl-1.5 text-sm/5 tracking-[-0.01em] whitespace-nowrap",
        "@4xl:absolute",
        site.place,
        site.wide && "hidden @4xl:flex"
      )}
    >
      <span
        aria-hidden="true"
        className="bg-brand text-cream grid size-7 place-items-center rounded-full text-[11px] font-semibold tabular-nums"
      >
        {index + 1}
      </span>
      <span className="text-ink font-medium">{site.override}</span>{" "}
      <span className="text-muted">on {site.component}</span>
    </li>
  );
}

function PromptMark() {
  return (
    <span
      aria-hidden="true"
      className="bg-primary text-on-primary grid size-14 flex-none place-items-center rounded-[14px]"
    >
      <svg
        className="size-7"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.25"
        viewBox="0 0 24 24"
      >
        <path d="M5 5 18 18M18.6 9.5 18 18l-8.5-.6" />
      </svg>
    </span>
  );
}

function PromptCard() {
  const prompt = useRef<HTMLParagraphElement>(null);
  return (
    <div className="bg-card shadow-float relative mx-auto -mt-16 flex w-[min(100%-3rem,640px)] flex-col gap-4 rounded-[20px] p-4 @xl:flex-row @xl:items-center @xl:gap-5 @xl:p-5">
      <PromptMark />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="text-brand text-[13px]/5 font-medium">
          Give this to Claude Code, Codex or Cursor
        </p>
        <p
          className="text-ink text-[17px]/6 font-medium tracking-[-0.015em] [overflow-wrap:anywhere]"
          ref={prompt}
        >
          {SETUP_PROMPT}
        </p>
        <ul className="mt-1 flex flex-wrap gap-1.5">
          {AGENT_STEPS.map((step) => (
            <li
              className="bg-pill text-muted rounded-full px-2.5 py-0.5 text-xs/5"
              key={step}
            >
              {step}
            </li>
          ))}
        </ul>
      </div>
      <CopyButton
        className="self-start @xl:self-center"
        promptRef={prompt}
        size="small"
      >
        Copy
      </CopyButton>
    </div>
  );
}

function HeroIntro() {
  return (
    <div className="flex flex-col items-center px-6 pt-14 pb-16 text-center @3xl:pt-20 @3xl:pb-20">
      <Heading
        className="max-w-[13em]"
        id="index-title"
        level={1}
        size="display"
      >
        Typography overrides, pinned where they render.
      </Heading>
      <div className="mt-7 max-w-[680px]">
        <Text size="lede">
          Retouche is a dev overlay for React. It marks every call site that
          overrides your design system’s typography, and every nested corner
          that doesn’t follow its container’s curve, so you decide whether to
          fix it or keep it.
        </Text>
      </div>
      <div className="mt-9 flex flex-wrap items-center justify-center gap-2">
        <CopyButton size="large" variant="primary" />
        <a
          className={buttonStyles({ size: "large", variant: "secondary" })}
          href="#properties"
        >
          See how it works
          <Icon name="arrowDown" />
        </a>
      </div>
      <p className="text-muted mt-5 text-sm/5">
        React 19 with Vite, Next.js 16 or Bun. Runs only in development.
      </p>
    </div>
  );
}

export function Hero() {
  return (
    <section aria-labelledby="index-title" className="scroll-mt-6" id="index">
      <HeroIntro />
      <div className="hatched border-line relative border-y border-dashed">
        <ul
          aria-label="Overrides Retouche pins"
          className="flex flex-col items-center gap-3 px-6 pt-10 pb-24 @4xl:block @4xl:h-[340px] @4xl:p-0"
        >
          {CALL_SITES.map((site, index) => (
            <CallSiteChip index={index} key={site.override} site={site} />
          ))}
        </ul>
      </div>
      <PromptCard />
      <p className="text-muted mt-6 flex items-center justify-center gap-2 px-6 text-[13px]/5">
        <span aria-hidden="true" className="bg-brand size-1.5 rounded-full" />
        Every pin is one call site, marked where it renders.
      </p>
    </section>
  );
}
