import instrumentSans from "./fonts/instrument-sans.woff2";

/**
 * The overlay sets type in Instrument Sans (SIL Open Font License 1.1),
 * registered under its own family name so it never collides with a font the
 * host page loads. A shadow root cannot declare `@font-face`, so the face goes
 * on `document.fonts`, which shadow trees share.
 */
export const OVERLAY_FONT_FAMILY = "Retouche Sans";

const BASE64_MARKER = ";base64,";

let isRegistered = false;

/** Decodes an inlined data URL to bytes, so no `font-src` policy can block it. */
function fontSource(source: string): ArrayBuffer | string {
  const markerAt = source.indexOf(BASE64_MARKER);
  if (!source.startsWith("data:") || markerAt === -1) {
    return `url(${JSON.stringify(source)})`;
  }
  const binary = atob(source.slice(markerAt + BASE64_MARKER.length));
  return Uint8Array.from(binary, (char) => char.codePointAt(0) ?? 0).buffer;
}

async function loadFace(face: FontFace): Promise<void> {
  try {
    await face.load();
  } catch {
    document.fonts.delete(face);
  }
}

/** Adds the overlay's face once; the CSS stack falls back to system fonts. */
export function registerOverlayFont(): void {
  if (isRegistered || typeof FontFace === "undefined") {
    return;
  }
  isRegistered = true;
  try {
    const face = new FontFace(OVERLAY_FONT_FAMILY, fontSource(instrumentSans), {
      display: "swap",
      weight: "400 700",
    });
    document.fonts.add(face);
    void loadFace(face);
  } catch {
    // A malformed source or a locked-down page: the fallback stack applies.
  }
}
