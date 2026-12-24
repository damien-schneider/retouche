export const STAMPED_EXTENSIONS = ["js", "jsx", "mjs", "tsx"] as const;

// A module name can end with a query.
export const STAMPED_FILE = new RegExp(
  String.raw`\.(?:${STAMPED_EXTENSIONS.join("|")})(?:$|\?)`,
  "u"
);

export const INSTALLED_PACKAGE = /(?:^|[\\/])node_modules[\\/]/u;

export function isStampedFile(fileName: string): boolean {
  return STAMPED_FILE.test(fileName) && !INSTALLED_PACKAGE.test(fileName);
}
