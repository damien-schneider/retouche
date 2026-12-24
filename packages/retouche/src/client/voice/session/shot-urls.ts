import type { SessionBackend } from "./session-backend";

export class ShotUrls {
  readonly #backend: SessionBackend;
  readonly #onChange: () => void;
  #urls: ReadonlyMap<string, string> = new Map();
  #loading = new Map<string, Promise<string | null>>();
  #aborter = new AbortController();

  constructor(backend: SessionBackend, onChange: () => void) {
    this.#backend = backend;
    this.#onChange = onChange;
  }

  get urls(): ReadonlyMap<string, string> {
    return this.#urls;
  }

  add(shotId: string, image: Blob): string {
    const previous = this.#urls.get(shotId);
    if (previous !== undefined) {
      URL.revokeObjectURL(previous);
    }
    const url = URL.createObjectURL(image);
    this.#urls = new Map(this.#urls).set(shotId, url);
    this.#onChange();
    return url;
  }

  async load(session: string, shot: string): Promise<string | null> {
    const known = this.#urls.get(shot);
    if (known !== undefined) {
      return known;
    }
    const loading = this.#loading.get(shot) ?? this.#fetch(session, shot);
    this.#loading.set(shot, loading);
    const url = await loading;
    this.#loading.delete(shot);
    return url;
  }

  async #fetch(session: string, shot: string): Promise<string | null> {
    const { signal } = this.#aborter;
    try {
      const image = await this.#backend.readShot({ session, shot }, signal);
      return signal.aborted ? null : this.add(shot, image);
    } catch {
      return null;
    }
  }

  clear(): void {
    this.#aborter.abort();
    this.#aborter = new AbortController();
    this.#loading = new Map();
    for (const url of this.#urls.values()) {
      URL.revokeObjectURL(url);
    }
    if (this.#urls.size > 0) {
      this.#urls = new Map();
      this.#onChange();
    }
  }
}
