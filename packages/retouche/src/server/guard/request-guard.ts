import { networkInterfaces } from "node:os";

import {
  isLoopbackAddress,
  isLoopbackHostname,
  unmappedAddress,
} from "../../host/loopback-host";
import { REQUEST_HEADER } from "../../protocol";
import { errorResponse } from "../json-response";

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

export function machineAddresses(): Set<string> {
  return new Set(
    Object.values(networkInterfaces()).flatMap((addresses) =>
      (addresses ?? []).map((own) => own.address)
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
    : errorResponse("Retouche only answers this machine.", 403);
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
