// @vitest-environment node
import { networkInterfaces } from "node:os";

import { describe, expect, it } from "vitest";

import {
  machineAddresses,
  OTHER_MACHINE_ERROR,
  rejectOtherMachine,
} from "../guard/request-guard";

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
      error: OTHER_MACHINE_ERROR,
    });
  });

  it("answers this machine's link-local addresses, which Node ends with their interface", () => {
    const own = Object.entries(networkInterfaces()).flatMap(
      ([name, addresses]) =>
        (addresses ?? [])
          .filter(({ address }) => address.startsWith("fe80:"))
          .map(({ address }) => `${address}%${name}`)
    );
    const refused = own.filter(
      (address) => rejectOtherMachine(address, machineAddresses()) !== null
    );

    expect(refused).toStrictEqual([]);
  });

  it("refuses a router whose link-local address is also this machine's on another interface", () => {
    expect(statusFrom("fe80::1%en0")).toBe(403);
  });

  it("refuses a connection whose address the server cannot read", () => {
    expect(statusFrom()).toBe(403);
  });
});
