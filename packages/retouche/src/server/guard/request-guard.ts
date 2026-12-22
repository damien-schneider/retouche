import { networkInterfaces } from "node:os";

import {
  isLoopbackAddress,
  isLoopbackHostname,
  unmappedAddress,
} from "../../host/loopback-host";
import { REQUEST_HEADER } from "../../protocol";
import { errorResponse } from "../json-response";

export const OTHER_MACHINE_ERROR =
  "Retouche only answers a page open on the machine running the dev server, not one on another device or a server in a container.";

const TRUSTED_FETCH_SITES = new Set(["same-origin", "none"]);

function hostnameOf(request: Request): string | null {
  const host = request.headers.get("host") ?? new URL(request.url).host;
  try {
    return new URL(`http://${host}`).hostname.toLowerCase();
  } catch {
    return null;
  }
}

// `.example.com` is Vite's form for a domain and its subdomains, `*.example.com` Next's for its subdomains.
function allowsHost(allowed: string, hostname: string): boolean {
  if (allowed.startsWith("*.")) {
    return hostname.endsWith(allowed.slice(1));
  }
  if (allowed.startsWith(".")) {
    return hostname.endsWith(allowed) || hostname === allowed.slice(1);
  }
  return hostname === allowed;
}

export function isAllowedHostname(
  hostname: string,
  allowedHosts: Iterable<string>
): boolean {
  return [...allowedHosts].some((allowed) => allowsHost(allowed, hostname));
}

// Node ends a link-local peer's address with its interface, `fe80::1%en0`, or
// with the interface's number on Windows; Bun leaves it out.
export function machineAddresses(): Set<string> {
  return new Set(
    Object.entries(networkInterfaces()).flatMap(([name, addresses]) =>
      (addresses ?? []).flatMap((own) =>
        own.family === "IPv6" && own.scopeid !== 0
          ? [
              own.address,
              `${own.address}%${name}`,
              `${own.address}%${own.scopeid}`,
            ]
          : [own.address]
      )
    )
  );
}

// A page opened on this machine through its LAN address connects from that address, not loopback.
function isThisMachine(
  address: string | undefined,
  ownAddresses: ReadonlySet<string>
): boolean {
  if (address === undefined) {
    return false;
  }
  return (
    isLoopbackAddress(address) || ownAddresses.has(unmappedAddress(address))
  );
}

export function rejectOtherMachine(
  address: string | undefined,
  ownAddresses: ReadonlySet<string>
): Response | null {
  return isThisMachine(address, ownAddresses)
    ? null
    : errorResponse(OTHER_MACHINE_ERROR, 403);
}

// Host check blocks DNS rebinding: a rebound domain is same-origin with itself.
export function rejectUntrustedHost(
  request: Request,
  allowedHosts: string[]
): Response | null {
  const hostname = hostnameOf(request);
  const isAllowedHost =
    hostname !== null &&
    (isLoopbackHostname(hostname) || isAllowedHostname(hostname, allowedHosts));
  if (isAllowedHost) {
    return null;
  }
  return errorResponse(
    `Retouche does not answer on ${hostname ?? "this host"}. Add it to RETOUCHE_HOSTS or allowedHosts.`,
    403
  );
}

export function rejectUntrustedCaller(
  request: Request,
  allowedHosts: string[]
): Response | null {
  const sent = request.headers.get(REQUEST_HEADER);
  if (sent === null || sent === "") {
    return errorResponse(
      `Retouche requests must send the ${REQUEST_HEADER} header.`,
      403
    );
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  const hostname = hostnameOf(request);
  // Browsers omit Sec-Fetch-Site only on insecure origins, never loopback.
  const mayOmitFetchSite =
    hostname !== null &&
    isAllowedHostname(hostname, allowedHosts) &&
    !isLoopbackHostname(hostname);
  const isTrustedSite =
    fetchSite === null ? mayOmitFetchSite : TRUSTED_FETCH_SITES.has(fetchSite);
  if (!isTrustedSite) {
    return errorResponse(
      "Retouche only answers requests from the app's own origin.",
      403
    );
  }

  return null;
}
