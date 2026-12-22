import { access, rm } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

import type { ListedTranscriber, LocalModel } from "../../../../protocol";
import type { VoiceModelLine } from "../../../../voice/transcription-wire";
import { failure, type RouteOutcome } from "../../../json-response";
import type { LocalTier, ModelPart } from "./local-catalog";
import {
  clearDeadDrafts,
  DamagedDownloadError,
  downloadPart,
} from "./part-download";

type ListedLocal = Extract<ListedTranscriber, { source: "local" }>;

const PROGRESS_EVERY_MS = 200;

interface Job {
  abort: AbortController;
  finished: Promise<void>;
  listeners: Set<(line: VoiceModelLine) => void>;
  received: number;
  saidAt: number;
  tier: LocalTier;
  total: number;
}

async function isPresent(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function sizeOf(parts: readonly ModelPart[]): number {
  return parts.reduce((sum, { bytes }) => sum + bytes, 0);
}

const diskFullSchema = z.object({ code: z.enum(["EDQUOT", "ENOSPC"]) });

function failureReason(tier: LocalTier, error: Error): string {
  if (error instanceof DamagedDownloadError) {
    return `${tier.name} came back damaged: try again.`;
  }
  if (diskFullSchema.safeParse(error).success) {
    return `The disk is full: ${tier.name} needs ${(sizeOf(tier.parts) / 1e9).toFixed(1)} GB. Free some space and try again.`;
  }
  return `Retouche couldn’t download ${tier.name} (${error.message}): check the network and try again.`;
}

function stateOf(
  missing: readonly ModelPart[],
  isDownloading: boolean
): ListedLocal["state"] {
  if (isDownloading) {
    return "downloading";
  }
  return missing.length === 0 ? "ready" : "missing";
}

export class ModelDownloads {
  readonly #folder: string;
  readonly #tiers: readonly LocalTier[];
  #job: Job | null = null;

  constructor(folder: string, tiers: readonly LocalTier[]) {
    this.#folder = folder;
    this.#tiers = tiers;
  }

  tier(id: LocalModel): LocalTier | null {
    return this.#tiers.find((tier) => tier.id === id) ?? null;
  }

  async missing(tier: LocalTier): Promise<ModelPart[]> {
    const present = await Promise.all(
      tier.parts.map(async ({ path }) => await isPresent(this.path(path)))
    );
    return tier.parts.filter((_, index) => present[index] !== true);
  }

  path(relative: string): string {
    return join(this.#folder, relative);
  }

  async listed(): Promise<ListedLocal[]> {
    return await Promise.all(
      this.#tiers.map(async (tier) => {
        const missing = await this.missing(tier);
        return {
          download: sizeOf(missing),
          folder: this.#folder,
          id: tier.id,
          model: tier.model,
          name: tier.name,
          source: "local" as const,
          state: stateOf(missing, this.#job?.tier.id === tier.id),
        };
      })
    );
  }

  follow(tier: LocalTier): RouteOutcome<ReadableStream<Uint8Array>> {
    const running = this.#job;
    if (running !== null && running.tier.id !== tier.id) {
      return failure(
        `Retouche is downloading ${running.tier.name}: wait for it, or cancel it first.`,
        409
      );
    }
    const job = running ?? this.#start(tier);
    const encoder = new TextEncoder();
    let listener: ((line: VoiceModelLine) => void) | null = null;
    const body = new ReadableStream<Uint8Array>({
      cancel: () => {
        if (listener !== null) {
          job.listeners.delete(listener);
        }
      },
      start: (controller) => {
        const said = (line: VoiceModelLine) => {
          controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
          if (line.kind !== "progress") {
            controller.close();
          }
        };
        listener = said;
        job.listeners.add(said);
        said({ kind: "progress", received: job.received, total: job.total });
      },
    });
    return { ok: true, value: body };
  }

  async cancel(id: LocalModel): Promise<void> {
    const job = this.#job;
    if (job?.tier.id === id) {
      job.abort.abort();
      await job.finished;
    }
  }

  async remove(tier: LocalTier): Promise<void> {
    await this.cancel(tier.id);
    const kept = new Set<string>();
    for (const other of this.#tiers) {
      const missing = await this.missing(other);
      const isWanted = missing.length === 0 || this.#job?.tier.id === other.id;
      const isKept = other.id !== tier.id && isWanted;
      for (const part of isKept ? other.parts : []) {
        kept.add(part.path);
      }
    }
    for (const part of tier.parts.filter(({ path }) => !kept.has(path))) {
      await rm(this.path(part.path), { force: true, recursive: true });
    }
  }

  #start(tier: LocalTier): Job {
    const job: Job = {
      abort: new AbortController(),
      finished: Promise.resolve(),
      listeners: new Set(),
      received: 0,
      saidAt: 0,
      tier,
      total: 0,
    };
    this.#job = job;
    job.finished = this.#run(job);
    return job;
  }

  async #run(job: Job): Promise<void> {
    const { abort, tier } = job;
    const say = (line: VoiceModelLine) => {
      for (const listener of job.listeners) {
        listener(line);
      }
    };
    try {
      await clearDeadDrafts(this.#folder);
      const missing = await this.missing(tier);
      job.total = sizeOf(missing);
      for (const part of missing) {
        await downloadPart(part, {
          folder: this.#folder,
          onBytes: (count) => {
            job.received += count;
            if (Date.now() - job.saidAt >= PROGRESS_EVERY_MS) {
              job.saidAt = Date.now();
              say({
                kind: "progress",
                received: job.received,
                total: job.total,
              });
            }
          },
          signal: abort.signal,
        });
      }
      this.#job = null;
      say({ kind: "done" });
    } catch (error) {
      this.#job = null;
      const failed = error instanceof Error ? error : new Error(String(error));
      say(
        abort.signal.aborted
          ? { kind: "cancelled" }
          : { error: failureReason(tier, failed), kind: "failed" }
      );
    }
  }
}
