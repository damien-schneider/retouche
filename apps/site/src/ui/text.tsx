import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "./class-names";

const textVariants = cva("", {
  defaultVariants: { size: "body", tone: "default" },
  variants: {
    size: {
      body: "text-[15px]/6 tracking-[-0.01em]",
      lede: "text-[clamp(1.0625rem,1.6cqw,1.1875rem)]/[1.5] tracking-[-0.012em]",
      small: "text-[13px]/5 tracking-[-0.005em]",
    },
    tone: {
      default: "text-body",
      inverse: "text-cream/70",
      muted: "text-muted",
    },
  },
});

export function Text({
  className,
  size,
  tone,
  ...props
}: ComponentProps<"p"> & VariantProps<typeof textVariants>) {
  return (
    <p className={cn(textVariants({ size, tone }), className)} {...props} />
  );
}
