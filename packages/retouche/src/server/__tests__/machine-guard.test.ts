// @vitest-environment node
import { describe, expect, it } from "vitest";

import { rejectOtherMachine } from "../guard/request-guard";

const OWN_ADDRESSES = new Set(["192.168.1.5", "fe80::1"]);

function statusFrom(address?: string): number {
  return rejectOtherMachine(address, OWN_ADDRESSES)?.status ?? 200;
}

describe("answering only the machine running the dev server", () => {
  it("answers a page this machine opened through its own LAN address", () => {
    expect(statusFrom("192.168.1.5")).toBe(200);
    expect(statusFrom("::ffff:192.168.1.5")).toBe(200);
    expect(statusFrom("fe80::1")).toBe(200);
  });

  it("answers loopback whatever the interfaces report", () => {
    expect(rejectOtherMachine("127.0.0.1", new Set())).toBeNull();
    expect(rejectOtherMachine("::ffff:127.0.0.1", new Set())).toBeNull();
  });

  it("refuses another machine on the same network", async () => {
    const response = rejectOtherMachine("192.168.1.23", OWN_ADDRESSES);

    expect(response?.status).toBe(403);
    await expect(response?.json()).resolves.toStrictEqual({
      error: "Retouche only answers this machine.",
    });
  });

  it("refuses a connection whose address the server cannot read", () => {
    expect(statusFrom()).toBe(403);
  });
});
