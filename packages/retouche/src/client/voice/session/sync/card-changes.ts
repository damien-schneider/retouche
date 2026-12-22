import type { VoiceSession } from "../../../../protocol";
import type { SessionChange } from "./session-view";

interface CardHost {
  onChange: () => void;
  post: (change: SessionChange) => Promise<VoiceSession | null>;
}

export class CardChanges {
  readonly dismissing = new Map<string, Promise<VoiceSession | null>>();
  readonly restoring = new Set<string>();
  readonly #host: CardHost;

  constructor(host: CardHost) {
    this.#host = host;
  }

  clear(): void {
    this.dismissing.clear();
    this.restoring.clear();
  }

  async dismiss(feedbackId: string): Promise<void> {
    const posted = this.#host.post({ feedbackId, kind: "dismiss" });
    this.dismissing.set(feedbackId, posted);
    this.#host.onChange();
    await posted;
    this.dismissing.delete(feedbackId);
    this.#host.onChange();
  }

  async restore(feedbackId: string): Promise<void> {
    this.restoring.add(feedbackId);
    this.#host.onChange();
    // A restore that overtook its dismiss would be undone by it.
    await this.dismissing.get(feedbackId);
    await this.#host.post({ feedbackId, kind: "restore" });
    this.restoring.delete(feedbackId);
    this.#host.onChange();
  }
}
