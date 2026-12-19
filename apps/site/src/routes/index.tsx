import { createFileRoute } from "@tanstack/react-router";
import { domMin, LazyMotion } from "motion/react";

import { BarArrow } from "../home/bar-arrow";
import { ConceptSection } from "../home/concepts/concept-section";
import { PROPERTY_CONCEPTS } from "../home/concepts/property-concepts";
import { Hero } from "../home/hero";
import { ClosingSection } from "../home/sections/closing-section";
import { QuestionsSection } from "../home/sections/questions-section";
import { SetupSection } from "../home/sections/setup-section";
import { SiteFooter } from "../home/site-footer";
import { SiteNav } from "../home/site-nav";
import { OverlayStory } from "../home/story/overlay-story";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <LazyMotion features={domMin} strict>
      <div className="@container relative mx-auto max-w-[1440px]">
        <a
          className="bg-card shadow-float text-ink rounded-m fixed top-4 left-4 z-50 -translate-y-24 px-3.5 py-2 text-sm font-medium transition-transform duration-150 focus:translate-y-0 motion-reduce:transition-none"
          href="#content"
        >
          Skip to content
        </a>
        <SiteNav />
        <main id="content">
          <Hero />
          <ConceptSection group={PROPERTY_CONCEPTS} />
          <OverlayStory />
          <SetupSection />
          <QuestionsSection />
          <ClosingSection />
        </main>
        <SiteFooter />
      </div>
      <BarArrow />
    </LazyMotion>
  );
}
