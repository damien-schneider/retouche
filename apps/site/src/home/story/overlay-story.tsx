import { useRef } from "react";

import { cn } from "../../ui/class-names";
import { Heading } from "../../ui/heading";
import { Text } from "../../ui/text";
import { SectionIntro } from "../sections/section-intro";
import { ActiveBeat, STORY_STEPS, StoryProgress } from "./story-timeline";
import { useStoryProgress } from "./use-story-progress";
import { StoryStage } from "./window/story-stage";

const STEP_LENGTH = "70vh";
// A link to a step lands its anchor just above where the step takes over.
const READING_LINE = 160;
const LANDING_GAP = 24;

function StoryTrack() {
  const track = useRef<HTMLDivElement>(null);
  const { beat, chapter, progress } = useStoryProgress(track);
  return (
    <div
      className="relative"
      ref={track}
      style={{
        height: `calc(100svh + ${STORY_STEPS.length} * ${STEP_LENGTH})`,
      }}
    >
      {STORY_STEPS.map(({ id }, index) => (
        <span
          aria-hidden="true"
          className="absolute"
          id={id}
          key={id}
          style={{
            scrollMarginTop: READING_LINE - LANDING_GAP,
            top: `calc(${index} * ${STEP_LENGTH} + ${READING_LINE}px)`,
          }}
        />
      ))}
      <div className="sticky top-0 flex h-svh flex-col justify-center gap-6 py-8 @5xl:grid @5xl:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] @5xl:items-center @5xl:gap-16">
        <StepCaptions step={chapter} />
        <StoryProgress value={progress}>
          <ActiveBeat value={beat}>
            <div className="bg-page shadow-float overflow-hidden rounded-3xl">
              <StoryStage />
            </div>
          </ActiveBeat>
        </StoryProgress>
      </div>
    </div>
  );
}

export function OverlayStory() {
  return (
    <section
      aria-labelledby="overlay-title"
      className="scroll-mt-6 px-6 @3xl:px-10 @6xl:px-16"
      data-story=""
      id="overlay"
    >
      <div className="max-w-[760px] pt-24 @6xl:pt-[110px]">
        <SectionIntro
          id="overlay"
          kicker="Overlay"
          lede="A bar sits on your page while you work. Open it to walk every override, see what it replaced, and trace it to the line that sets it. Scroll to watch one get fixed."
          title="A pin on the page. A panel that explains it."
        />
      </div>
      <StoryTrack />
    </section>
  );
}

function StepCaptions({ step }: { step: number }) {
  return (
    <div className="flex flex-col gap-5">
      <ol aria-hidden="true" className="flex gap-1.5">
        {STORY_STEPS.map(({ id }, index) => (
          <li
            className={cn(
              "h-1 w-6 rounded-full transition-colors duration-200 motion-reduce:transition-none",
              index <= step ? "bg-brand" : "bg-line"
            )}
            key={id}
          />
        ))}
      </ol>
      <ol className="grid">
        {STORY_STEPS.map(({ description, id, title }, index) => (
          <li
            aria-current={index === step ? "step" : undefined}
            className={cn(
              "flex flex-col gap-2 transition-[opacity,translate] ease-out [grid-area:1/1]",
              index === step
                ? "translate-y-0 opacity-100 delay-75 duration-250"
                : "pointer-events-none translate-y-1 opacity-0 duration-150"
            )}
            key={id}
          >
            <p
              aria-hidden="true"
              className="text-muted text-[13px]/5 font-medium tabular-nums"
            >
              Step {index + 1} of {STORY_STEPS.length}
            </p>
            <Heading level={3} size="subheading">
              {title}
            </Heading>
            <Text>{description}</Text>
          </li>
        ))}
      </ol>
    </div>
  );
}
