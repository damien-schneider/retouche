import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { vi } from "vitest";

const cloneOutside = structuredClone;

// The fake stores copies made outside jsdom, whose ArrayBuffer is not the page's.
function cloneInPage<Value>(value: Value): ArrayBuffer | Value {
  return value instanceof ArrayBuffer
    ? value.slice(0, value.byteLength)
    : cloneOutside(value);
}

/** An empty IndexedDB, until the next `vi.unstubAllGlobals()`. */
export function emptyBrowserStorage(): void {
  vi.stubGlobal("structuredClone", cloneInPage);
  vi.stubGlobal("indexedDB", new IDBFactory());
}
