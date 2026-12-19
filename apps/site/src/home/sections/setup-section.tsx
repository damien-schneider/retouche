import { cn } from "../../ui/class-names";
import { Heading } from "../../ui/heading";
import { Text } from "../../ui/text";
import { CopyButton } from "../copy-prompt";

// What the agent does with the prompt, as the README lists it.
const STEPS = [
  {
    body: "Installs retouche-dev as a dev dependency, for React 19 with Vite, Next.js 16 or Bun.",
    title: "Checks your stack",
  },
  {
    body: "Lists the components that style their own text, whatever styles them: Tailwind, CSS Modules, plain CSS or CSS-in-JS.",
    title: "Finds your type",
  },
  {
    body: "Adds the config, the dev route, the instrument import and the overlay, for development only.",
    title: "Wires the overlay",
  },
  {
    body: "Pins mark the overrides. Click the count on the floating bar to open the panel.",
    title: "You open localhost",
  },
] as const;

function SetupSteps() {
  return (
    <ol className="flex flex-col gap-2.5">
      {STEPS.map((step, index) => {
        const isLast = index === STEPS.length - 1;
        return (
          <li
            className={cn(
              "flex gap-4 rounded-[18px] p-5",
              isLast ? "bg-cream text-night" : "bg-cream/[0.06] text-cream"
            )}
            key={step.title}
          >
            <span
              aria-hidden="true"
              className={cn(
                "grid size-7 flex-none place-items-center rounded-full text-xs font-semibold tabular-nums",
                isLast ? "bg-night text-cream" : "bg-cream/10 text-cream"
              )}
            >
              {index + 1}
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="text-base/6 font-medium tracking-[-0.01em]">
                {step.title}
              </h3>
              <p
                className={cn(
                  "text-sm/[1.55]",
                  isLast ? "text-night/70" : "text-cream/65"
                )}
              >
                {step.body}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function SetupSection() {
  return (
    <section
      aria-labelledby="setup-title"
      className="scroll-mt-6 px-3 @3xl:px-10 @6xl:px-16"
      id="setup"
    >
      <div className="bg-night grid gap-12 rounded-[32px] px-6 py-14 @3xl:px-14 @3xl:py-20 @5xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] @5xl:gap-16 @6xl:px-[72px]">
        <div className="flex flex-col items-start">
          <p className="text-cream flex items-center gap-2.5 text-[15px]/6 font-medium tracking-[-0.01em]">
            <span
              aria-hidden="true"
              className="bg-brand-soft size-[9px] rounded-full"
            />
            Setup
          </p>
          <Heading
            className="mt-5"
            id="setup-title"
            size="subsection"
            tone="inverse"
          >
            One prompt. Your agent does the rest.
          </Heading>
          <div className="mt-6">
            <Text size="lede" tone="inverse">
              Paste it into Claude Code, Codex, Cursor or any coding agent
              working in your React app. It reads the setup guide and wires
              Retouche for you.
            </Text>
          </div>
          <CopyButton className="mt-9" size="medium" variant="inverse" />
        </div>
        <SetupSteps />
      </div>
    </section>
  );
}
