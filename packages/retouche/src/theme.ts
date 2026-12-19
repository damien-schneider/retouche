export const EASE_MORPH = "cubic-bezier(0.32, 0.72, 0, 1)";

export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

/**
 * The overlay's design system: warm neutrals, one graphite action, ochre for
 * what needs attention. Depth comes from tone and soft shadow, never outlines:
 * the ground (`canvas`) sits lowest, raised objects are `bg`, and wells
 * (`card`, `bg-pressed`) sit one step below whatever holds them. Tints are
 * translucent so the same token reads right on the ground and on a raised
 * surface.
 */
const SHARED_TOKENS = `
  --rt-pill: 999px;
  --rt-radius-surface: 16px;
  --rt-radius-card: 12px;
  --rt-radius-row: 10px;
  --rt-radius-xs: 8px;
  --rt-radius-tiny: 5px;
  --rt-type-micro: 11px;
  --rt-type-caption: 12px;
  --rt-type-small: 13px;
  --rt-type-base: 14px;
  --rt-type-medium: 15px;
  --rt-type-large: 16px;
  --rt-type-lead: 17px;
  --rt-type-subheading: 20px;
  --rt-weight-regular: 400;
  --rt-weight-medium: 500;
  --rt-weight-strong: 600;
  --rt-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --rt-ease-morph: ${EASE_MORPH};
  --rt-ease-exit: cubic-bezier(0.4, 0, 0.7, 1);
  --rt-ease-spring: linear(0, 0.067 5%, 0.206 10%, 0.36 15%, 0.502 20%, 0.622 25%, 0.718 30%, 0.793 35%, 0.85 40%, 0.893 45%, 0.924 50%, 0.947 55%, 0.963 60%, 0.975 65%, 0.983 70%, 0.989 75%, 0.993 80%, 0.996 85%, 0.998 90%, 0.999 95%, 1);
  --rt-font: "Retouche Sans", "Instrument Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
`;

const LIGHT_TOKENS = `
  color-scheme: light;
  --rt-canvas: #f5f5f2;
  --rt-bg: #ffffff;
  --rt-bg-subtle: rgb(100 88 30 / 4.5%);
  --rt-bg-hover: rgb(100 88 30 / 7.5%);
  --rt-bg-pressed: rgb(100 88 30 / 12%);
  --rt-selected: rgb(100 88 30 / 12%);
  --rt-card: rgb(100 88 30 / 7%);
  --rt-card-ring: 0 0 0 0 transparent;
  --rt-well: none;
  --rt-tab: #ffffff;
  --rt-tab-raise: 0 0 1px rgb(44 45 39 / 14%), 0 1px 3px rgb(44 45 39 / 9%);
  --rt-tab-edge: none;
  --rt-tab-lift: drop-shadow(0 0 0.5px rgb(44 45 39 / 22%)) drop-shadow(0 1px 1.5px rgb(44 45 39 / 10%));
  --rt-border: rgb(100 88 30 / 13%);
  --rt-text: #2c2d27;
  --rt-text-title: #3c3c30;
  --rt-text-body: #4a4b44;
  --rt-text-muted: #62635b;
  --rt-text-faint: #6e6f67;
  --rt-text-ghost: #a3a49c;
  --rt-primary: #3c3c30;
  --rt-primary-hover: #2c2d27;
  --rt-primary-text: #f9f9e1;
  --rt-accent: #8c6a1c;
  --rt-accent-soft: #c9a45c;
  --rt-accent-ink: #7a5c17;
  --rt-accent-solid: #8c6a1c;
  --rt-accent-text: #f9f9e1;
  --rt-highlight: #f3f4d2;
  --rt-error: #a8432f;
  --rt-error-ink: #93392a;
  --rt-error-wash: #f6ece9;
  --rt-added: #59724b;
  --rt-flash: #7a5fb0;
  --rt-flash-ink: #5e4791;
  --rt-syntax-keyword: #9b3f57;
  --rt-syntax-string: #4f6b3f;
  --rt-syntax-type: #6a5596;
  --rt-tooltip: #2c2d27;
  --rt-tooltip-text: #f9f9e1;
  --rt-tooltip-muted: #b5b6ad;
  --rt-clay-top: 0.97;
  --rt-clay: 0.9;
  --rt-clay-low: 0.82;
  --rt-clay-ink: 0.42;
  --rt-glass: rgb(255 255 255 / 92%);
  --rt-glass-highlight: rgb(255 255 255 / 90%);
  --rt-glass-rim: rgb(255 255 255 / 60%);
  --rt-glass-stroke: rgb(44 45 39 / 9%);
  --rt-dock: #ffffff;
  --rt-dock-edge: rgb(44 45 39 / 9%);
  --rt-shadow-low: 0 0 1px rgb(44 45 39 / 10%), 0 1px 3px rgb(44 45 39 / 7%);
  --rt-shadow: 0 1px 2px rgb(44 45 39 / 5%), 0 4px 12px -2px rgb(44 45 39 / 6%), 0 12px 32px rgb(29 30 33 / 9%);
  --rt-shadow-lifted: 0 2px 4px rgb(44 45 39 / 6%), 0 10px 24px -4px rgb(44 45 39 / 10%), 0 28px 56px -8px rgb(29 30 33 / 16%);
  --rt-shadow-popover: 0 0 0 1px rgb(44 45 39 / 7%), 0 12px 32px rgb(29 30 33 / 10%);
`;

const DARK_TOKENS = `
  color-scheme: dark;
  --rt-canvas: #1c1d19;
  --rt-bg: #262722;
  --rt-bg-subtle: rgb(249 249 225 / 4%);
  --rt-bg-hover: rgb(249 249 225 / 7%);
  --rt-bg-pressed: rgb(249 249 225 / 10%);
  --rt-selected: rgb(249 249 225 / 10%);
  --rt-card: rgb(249 249 225 / 4.5%);
  --rt-card-ring: 0 0 0 0 transparent;
  --rt-well: none;
  --rt-tab: #3d3e37;
  --rt-tab-raise: 0 0 1px rgb(0 0 0 / 60%), 0 1px 3px rgb(0 0 0 / 35%), inset 0 1px 0 rgb(249 249 225 / 6%);
  --rt-tab-edge: inset 0 1px 0 rgb(249 249 225 / 6%);
  --rt-tab-lift: drop-shadow(0 0 0.5px rgb(0 0 0 / 70%)) drop-shadow(0 1px 2px rgb(0 0 0 / 35%));
  --rt-border: rgb(249 249 225 / 9%);
  --rt-text: #edece3;
  --rt-text-title: #f9f9e1;
  --rt-text-body: #d3d2c8;
  --rt-text-muted: #a9aaa0;
  --rt-text-faint: #939489;
  --rt-text-ghost: #6b6c63;
  --rt-primary: #f2f1de;
  --rt-primary-hover: #f9f9e1;
  --rt-primary-text: #2c2d27;
  --rt-accent: #d2ae66;
  --rt-accent-soft: #8c6a1c;
  --rt-accent-ink: #ddbb76;
  --rt-accent-solid: #d2ae66;
  --rt-accent-text: #2c2d27;
  --rt-highlight: #3b3a26;
  --rt-error: #e5937d;
  --rt-error-ink: #efa996;
  --rt-error-wash: #3a2722;
  --rt-added: #a7bc93;
  --rt-flash: #a893db;
  --rt-flash-ink: #c4b4ee;
  --rt-syntax-keyword: #e4a0ae;
  --rt-syntax-string: #b6ca9c;
  --rt-syntax-type: #c2b1e6;
  --rt-tooltip: #42433b;
  --rt-tooltip-text: #f9f9e1;
  --rt-tooltip-muted: #b5b6ad;
  --rt-clay-top: 0.58;
  --rt-clay: 0.47;
  --rt-clay-low: 0.38;
  --rt-clay-ink: 0.93;
  --rt-glass: rgb(38 39 34 / 92%);
  --rt-glass-highlight: rgb(249 249 225 / 8%);
  --rt-glass-rim: rgb(249 249 225 / 6%);
  --rt-glass-stroke: rgb(0 0 0 / 55%);
  --rt-dock: #2e2f29;
  --rt-dock-edge: transparent;
  --rt-shadow-low: 0 0 1px rgb(0 0 0 / 60%), 0 1px 3px rgb(0 0 0 / 30%), inset 0 1px 0 rgb(249 249 225 / 4%);
  --rt-shadow: 0 1px 2px rgb(0 0 0 / 22%), 0 4px 12px -2px rgb(0 0 0 / 28%), 0 12px 32px rgb(0 0 0 / 38%);
  --rt-shadow-lifted: 0 2px 4px rgb(0 0 0 / 24%), 0 10px 24px -4px rgb(0 0 0 / 34%), 0 28px 56px -8px rgb(0 0 0 / 48%);
  --rt-shadow-popover: 0 0 0 1px rgb(249 249 225 / 9%), 0 12px 32px rgb(0 0 0 / 50%);
`;

export function themeTokens(selector: string): string {
  return `
${selector} {${SHARED_TOKENS}${LIGHT_TOKENS}}
@media (prefers-color-scheme: dark) {
${selector}:not([data-theme="light"]) {${DARK_TOKENS}}
}
${selector}[data-theme="dark"] {${DARK_TOKENS}}
`;
}
