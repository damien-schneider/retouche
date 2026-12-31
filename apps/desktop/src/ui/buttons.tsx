import type { ComponentProps } from "react";

type ButtonProps = ComponentProps<"button">;

function classes(...names: (string | undefined)[]): string {
  return names.filter((name) => name !== undefined).join(" ");
}

const PRESSED = "transition-[background-color,scale] active:scale-[0.97]";

/** On glass or on the transcript: it only shows its shape under the pointer. */
export function QuietButton({ className, ...props }: ButtonProps) {
  return (
    <button
      className={classes(
        "flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 whitespace-nowrap hover:bg-fill active:bg-fill-strong disabled:opacity-40 disabled:hover:bg-transparent aria-expanded:bg-fill-strong aria-pressed:bg-fill-strong",
        PRESSED,
        className
      )}
      type="button"
      {...props}
    />
  );
}

interface IconButtonProps extends ButtonProps {
  /** Read aloud, and shown under a pointer that rests. */
  label: string;
}

export function IconButton({ className, label, ...props }: IconButtonProps) {
  return (
    <QuietButton
      aria-label={label}
      className={classes("w-8 justify-center px-0 [&>svg]:size-5", className)}
      title={label}
      {...props}
    />
  );
}

export function SolidButton({ className, ...props }: ButtonProps) {
  return (
    <button
      className={classes(
        "h-7 shrink-0 rounded-full bg-ink px-3 font-medium text-surface hover:opacity-90 disabled:opacity-40",
        PRESSED,
        className
      )}
      type="button"
      {...props}
    />
  );
}
