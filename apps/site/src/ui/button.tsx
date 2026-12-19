import { cva, type VariantProps } from "class-variance-authority";

// Reflet's buttons: one graphite primary per view, a pill-toned secondary, a
// ghost for the rest. Corners step down with the height, so a button always
// nests concentrically in the well that holds it.
export const buttonStyles = cva(
  [
    "inline-flex flex-none items-center justify-center font-medium whitespace-nowrap select-none",
    "transition-[background-color,color,scale] duration-150 ease-out active:scale-[0.98] motion-reduce:active:scale-100",
    "disabled:pointer-events-none disabled:opacity-40",
  ],
  {
    defaultVariants: { size: "medium", variant: "secondary" },
    variants: {
      size: {
        large:
          "h-11 gap-2 rounded-[14px] px-5 text-[15px] tracking-[-0.01em] [&_svg]:size-4",
        medium:
          "rounded-m h-9 gap-2 px-[15px] text-sm tracking-[-0.01em] [&_svg]:size-4",
        small:
          "h-[30px] gap-1.5 rounded-s px-[11px] text-[13px] tracking-[-0.005em] [&_svg]:size-3.5",
        icon: "size-[30px] rounded-s [&_svg]:size-3.5",
      },
      variant: {
        ghost: "text-muted hover:bg-wash hover:text-ink",
        inverse: "bg-cream text-night hover:bg-white",
        "inverse-ghost": "text-cream/70 hover:bg-cream/10 hover:text-cream",
        primary: "bg-primary text-on-primary hover:bg-primary-hover",
        secondary: "bg-pill text-ink hover:bg-line",
      },
    },
  }
);

export type ButtonStyle = VariantProps<typeof buttonStyles>;
