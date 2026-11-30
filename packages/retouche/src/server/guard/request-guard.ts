import { isLoopbackHostname } from "../../host/loopback-host";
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

// Host check blocks DNS rebinding: a rebound domain is same-origin with itself.
export function rejectUntrustedHost(
  request: Request,
  allowedHosts: string[]
): Response | null {
  const hostname = hostnameOf(request);
  const isAllowedHost =
    hostname !== null &&
    (isLoopbackHostname(hostname) || allowedHosts.includes(hostname));
  if (!isAllowedHost) {
    return errorResponse(
      "Retouche only answers on localhost. Add other dev hostnames to allowedHosts or RETOUCHE_HOSTS.",
      403
    );
  }
  return null;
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
    allowedHosts.includes(hostname) &&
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
