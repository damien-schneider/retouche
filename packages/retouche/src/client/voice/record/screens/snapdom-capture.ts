import type { SnapdomOptions } from "@zumer/snapdom";

import { WIDGET_MARKER } from "../../../shell/widget-events";
import { blobDataUrl } from "./blob-data-url";

export interface CapturedScreen {
  blob: Blob;
  dataUrl: string;
}

const TIMEOUT_MS = 10_000;
const MAX_WIDTH = 2400;
const JPEG_QUALITY = 0.85;
const WARM_DPR = 0.25;
const WARM_WAIT_MS = 1000;

function pageBackground(): string {
  for (const element of [document.documentElement, document.body]) {
    const color = getComputedStyle(element).backgroundColor;
    if (color !== "transparent" && color !== "rgba(0, 0, 0, 0)") {
      return color;
    }
  }
  return "#ffffff";
}

interface Render {
  dpr: number;
  isYielding?: boolean;
  skip?: (element: Element) => boolean;
}

function snapOptions({
  dpr,
  isYielding = false,
  skip,
}: Render): SnapdomOptions {
  return {
    backgroundColor: pageBackground(),
    clip: "viewport",
    dpr,
    embedFonts: true,
    exclude: skip ? [`[${WIDGET_MARKER}]`, skip] : [`[${WIDGET_MARKER}]`],
    fast: !isYielding,
    invalidate: true,
    reconcile: true,
  };
}

async function rendered(render: Render): Promise<HTMLCanvasElement | null> {
  const loaded = await import("@zumer/snapdom").catch(() => null);
  return loaded
    ? await loaded.snapdom
        .toCanvas(document.body, snapOptions(render))
        .catch(() => null)
    : null;
}

export async function renderViewport(
  render: Render
): Promise<HTMLCanvasElement | null> {
  const timeout = Promise.withResolvers<null>();
  const timer = window.setTimeout(() => {
    timeout.resolve(null);
  }, TIMEOUT_MS);
  try {
    return await Promise.race([rendered(render), timeout.promise]);
  } finally {
    window.clearTimeout(timer);
  }
}

let isWarm = false;

export function warmCapture(): () => void {
  if (isWarm) {
    return () => {};
  }
  const warm = () => {
    isWarm = true;
    void renderViewport({ dpr: WARM_DPR, isYielding: true });
  };
  if ("requestIdleCallback" in globalThis) {
    const request = requestIdleCallback(warm, { timeout: WARM_WAIT_MS });
    return () => {
      cancelIdleCallback(request);
    };
  }
  const timer = window.setTimeout(warm, WARM_WAIT_MS);
  return () => {
    window.clearTimeout(timer);
  };
}

function fitted(canvas: HTMLCanvasElement): HTMLCanvasElement {
  if (canvas.width <= MAX_WIDTH) {
    return canvas;
  }
  const resized = document.createElement("canvas");
  resized.width = MAX_WIDTH;
  resized.height = Math.max(
    1,
    Math.round((canvas.height * MAX_WIDTH) / canvas.width)
  );
  const context = resized.getContext("2d");
  if (!context) {
    return canvas;
  }
  context.imageSmoothingQuality = "high";
  context.drawImage(canvas, 0, 0, resized.width, resized.height);
  return resized;
}

async function jpegOf(canvas: HTMLCanvasElement): Promise<Blob | null> {
  const encoded = Promise.withResolvers<Blob | null>();
  canvas.toBlob(encoded.resolve, "image/jpeg", JPEG_QUALITY);
  return await encoded.promise;
}

export async function captureViewport(): Promise<CapturedScreen | null> {
  try {
    const canvas = await renderViewport({ dpr: 1 });
    const blob = canvas ? await jpegOf(fitted(canvas)) : null;
    const dataUrl = blob ? await blobDataUrl(blob) : null;
    return blob && dataUrl !== null ? { blob, dataUrl } : null;
  } catch {
    return null;
  }
}
