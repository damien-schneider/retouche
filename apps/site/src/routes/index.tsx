import { createFileRoute } from "@tanstack/react-router";
import { domMin, LazyMotion } from "motion/react";

import { BarArrow } from "../home/bar-arrow";
import { ConceptSection } from "../home/concepts/concept-section";
import { PROPERTY_CONCEPTS } from "../home/concepts/property-concepts";
import { Intro } from "../home/intro";
import { Sidebar } from "../home/sidebar";
import { SiteCredits, SiteHeader } from "../home/site-header";
import { OverlayStory } from "../home/story/overlay-story";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <LazyMotion features={domMin} strict>
      <div className="@container relative">
        <a
          className="bg-card shadow-float text-ink fixed top-16 left-4 z-50 -translate-y-32 rounded-lg px-3 py-2 text-sm font-medium transition-transform duration-150 focus:translate-y-0 motion-reduce:transition-none @2xl:top-4"
          href="#content"
        >
          Skip to content
        </a>
        <div className="relative z-10 w-fit @4xl:sticky @4xl:top-0">
          <SiteHeader />
          <Sidebar />
        </div>
        <main
          className="mx-auto flex max-w-[640px] flex-col gap-20 px-6 pt-16 @2xl:px-8"
          id="content"
        >
          <Intro />
          <ConceptSection group={PROPERTY_CONCEPTS} />
          <OverlayStory />
        </main>
        <SiteCredits />
      </div>
      <BarArrow />
    </LazyMotion>
  );
}
