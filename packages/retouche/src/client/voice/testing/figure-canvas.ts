import { vi } from "vitest";

const step = () => {};

// Called with `new`, which gives back the object it returns.
function drawnPath(path: string) {
  return { path };
}

/** Its picture is the text of the outlines drawn on it. */
class TextCanvas {
  readonly #drawn: string[] = [];

  async convertToBlob({ type }: { type: string }): Promise<Blob> {
    return await Promise.resolve(new Blob(this.#drawn, { type }));
  }

  getContext() {
    return {
      drawImage: step,
      fill: ({ path }: { path: string }) => {
        this.#drawn.push(path);
      },
      restore: step,
      save: step,
      scale: step,
      stroke: step,
      translate: step,
    };
  }
}

/** Gives jsdom the canvas it lacks, until the next `vi.unstubAllGlobals()`. */
export function stubFigureCanvas(): void {
  vi.stubGlobal(
    "createImageBitmap",
    vi
      .fn<() => Promise<{ close: () => void; height: number; width: number }>>()
      .mockResolvedValue({ close: step, height: 1600, width: 2560 })
  );
  vi.stubGlobal("Path2D", drawnPath);
  vi.stubGlobal("OffscreenCanvas", TextCanvas);
}
