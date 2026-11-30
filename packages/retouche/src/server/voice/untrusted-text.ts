const UNTRUSTED_TAG = /<(?<slash>\/?)untrusted/gi;

export function inertUntrustedTags(text: string): string {
  return text.replaceAll(UNTRUSTED_TAG, "&lt;$<slash>untrusted");
}
