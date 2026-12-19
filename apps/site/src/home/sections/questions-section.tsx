import { Heading } from "../../ui/heading";

const QUESTIONS = [
  {
    answer:
      "No. Retouche runs only in development, and the agent installs it as a dev dependency.",
    question: "Does it ship to production?",
  },
  {
    answer:
      "React 19, with Vite (TanStack Start and React Router included), Next.js 16 on the App Router with Turbopack, or Bun 1.2.3 or later.",
    question: "What does it need?",
  },
  {
    answer:
      "A className or style at a call site that changes the typography of a component you listed: its size, weight, family, texture or color. A nested corner that doesn’t follow its container’s curve counts too.",
    question: "What counts as an override?",
  },
  {
    answer:
      "Fix the call site, or allow the classes in retouche.config.ts. This site allows its ink and muted text colors, so those never get a pin.",
    question: "What if I meant it?",
  },
  {
    answer:
      "Yes. Highlight renders flashes each component as it renders, with a count, and the panel shows what changed: a prop, its state, a context, or nothing at all.",
    question: "Can it show what re-renders?",
  },
  {
    answer:
      "The retouche name on npm belongs to another project, so the package is retouche-dev. Its source is on GitHub.",
    question: "Why retouche-dev?",
  },
] as const;

export function QuestionsSection() {
  return (
    <section
      aria-labelledby="questions-title"
      className="grid scroll-mt-6 gap-12 px-6 py-24 @3xl:px-10 @5xl:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] @5xl:gap-16 @6xl:px-16 @6xl:py-[110px]"
      id="questions"
    >
      <Heading className="max-w-[9ch]" id="questions-title" size="subsection">
        Common questions
      </Heading>
      <dl className="grid gap-x-12 gap-y-9 @3xl:grid-cols-2">
        {QUESTIONS.map(({ answer, question }) => (
          <div className="flex flex-col gap-1.5" key={question}>
            <dt className="text-ink text-base/6 font-medium tracking-[-0.01em]">
              {question}
            </dt>
            <dd className="text-muted text-sm/[1.55]">{answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
