import { useEffect, useState } from "react";

import { REPOSITORY } from "../credits";
import { buttonStyles } from "../ui/button";
import { cn } from "../ui/class-names";
import { Icon } from "../ui/icon";
import { fetchStars } from "./github-stars";
import { SiteLogo } from "./logo/site-logo";

const STAR_COUNT = new Intl.NumberFormat("en", { notation: "compact" });

export const PAGE_SECTIONS = [
  { id: "properties", label: "Properties" },
  { id: "overlay", label: "Overlay" },
  { id: "setup", label: "Setup" },
  { id: "questions", label: "Questions" },
] as const;

function useStars(): number | null {
  const [stars, setStars] = useState(import.meta.env.GITHUB_STARS);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      const fresh = await fetchStars(controller.signal);
      if (fresh !== null) {
        setStars(fresh);
      }
    };
    void refresh();
    return () => {
      controller.abort();
    };
  }, []);
  return stars;
}

function GitHubLink() {
  const stars = useStars();
  const label =
    stars === null
      ? "Retouche on GitHub"
      : `Retouche on GitHub, ${stars} ${stars === 1 ? "star" : "stars"}`;
  return (
    <a
      aria-label={label}
      className={buttonStyles({ size: "small", variant: "ghost" })}
      href={`https://github.com/${REPOSITORY}`}
      rel="noopener noreferrer"
      target="_blank"
    >
      <Icon name="github" />
      <span className="hidden @xl:inline">GitHub</span>
      {stars !== null && (
        <span className="text-muted tabular-nums">
          {STAR_COUNT.format(stars)}
        </span>
      )}
    </a>
  );
}

export function SiteNav() {
  // The live overlay bar docks top-center, so on narrow screens the nav starts below it instead of under it.
  return (
    <header className="mt-14 flex h-[76px] items-center justify-between gap-6 px-6 @3xl:mt-0 @3xl:px-10 @6xl:px-16">
      <div className="flex items-center gap-8">
        <SiteLogo />
        <nav aria-label="On this page" className="hidden @4xl:block">
          <ul className="flex items-center gap-0.5">
            {PAGE_SECTIONS.map(({ id, label }) => (
              <li key={id}>
                <a
                  className={cn(
                    buttonStyles({ size: "small", variant: "ghost" }),
                    "text-sm"
                  )}
                  href={`#${id}`}
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="flex items-center gap-1.5">
        <GitHubLink />
        <a
          className={buttonStyles({ size: "small", variant: "primary" })}
          href="#setup"
        >
          Get started
        </a>
      </div>
    </header>
  );
}
