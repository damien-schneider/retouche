const LOOPBACK_HOSTNAMES = new Set(["localhost", "[::1]"]);
const LOOPBACK_IPV4 = /^127(?:\.\d{1,3}){3}$/;
const IPV4_MAPPED_PREFIX = "::ffff:";

export function isLoopbackHostname(hostname: string): boolean {
  return (
    LOOPBACK_HOSTNAMES.has(hostname) ||
    hostname.endsWith(".localhost") ||
    LOOPBACK_IPV4.test(hostname)
  );
}

export function isLoopbackAddress(address: string | undefined): boolean {
  if (address === undefined) {
    return false;
  }
  const ipv4 = address.startsWith(IPV4_MAPPED_PREFIX)
    ? address.slice(IPV4_MAPPED_PREFIX.length)
    : address;
  return address === "::1" || LOOPBACK_IPV4.test(ipv4);
}
