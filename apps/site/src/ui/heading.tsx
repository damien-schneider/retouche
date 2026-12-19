import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "./class-names";

// The site's type scale. Retouche watches this component, so a page sets type
// through these variants and never through a className at the call site.
const headingVariants = cva("text-balance", {
  defaultVariants: { size: "item", tone: "default" },
  variants: {
    size: {
      closing:
        "text-[clamp(3.25rem,10.5cqw,8.5rem)]/[0.92] font-medium tracking-[-0.045em]",
      display:
        "text-[clamp(2.75rem,7.4cqw,6.25rem)]/[0.96] font-medium tracking-[-0.046em]",
      item: "text-base/6 font-semibold tracking-[-0.01em]",
      section:
        "text-[clamp(2.5rem,5.4cqw,4rem)]/[1] font-medium tracking-[-0.042em]",
      subheading: "text-[22px]/7 font-medium tracking-[-0.03em]",
      subsection:
        "text-[clamp(2.25rem,4.6cqw,3.5rem)]/[1.02] font-medium tracking-[-0.041em]",
    },
    tone: {
      default: "text-title",
      inverse: "text-cream",
      plain: "text-ink",
    },
  },
});

const HEADING_TAGS = { 1: "h1", 2: "h2", 3: "h3" } as const;

type HeadingProps = ComponentProps<"h2"> &
  VariantProps<typeof headingVariants> & { level?: keyof typeof HEADING_TAGS };

export function Heading({
  className,
  level = 2,
  size,
  tone,
  ...props
}: HeadingProps) {
  const Tag = HEADING_TAGS[level];
  return (
    <Tag
      className={cn(headingVariants({ size, tone }), className)}
      {...props}
    />
  );
}
