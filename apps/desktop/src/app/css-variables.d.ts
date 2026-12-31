import "react";

declare module "react" {
  // The variables that the style sheets read.
  interface CSSProperties {
    [variable: `--${string}`]: number | string | undefined;
  }
}
