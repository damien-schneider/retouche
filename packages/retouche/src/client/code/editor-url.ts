import type { EditorId, SourceFile } from "../../protocol";

type EditorLink = (
  absolutePath: string,
  line: number,
  column: number
) => string;

// VS Code-family links want `/c:/dir/file.tsx` on Windows. `encodeURI` keeps
// `#` and `?`, which would cut the path at a fragment or a query.
const fileSchemeLink =
  (scheme: string): EditorLink =>
  (absolutePath, line, column) => {
    const slashed = absolutePath.replaceAll("\\", "/");
    const rooted = slashed.startsWith("/") ? slashed : `/${slashed}`;
    const encoded = encodeURI(rooted)
      .replaceAll("#", "%23")
      .replaceAll("?", "%3F");
    return `${scheme}://file${encoded}:${line}:${column}`;
  };

const EDITOR_LINKS: Record<EditorId, EditorLink> = {
  cursor: fileSchemeLink("cursor"),
  vscode: fileSchemeLink("vscode"),
  webstorm: (absolutePath, line, column) =>
    `webstorm://open?${new URLSearchParams({
      column: String(column),
      file: absolutePath,
      line: String(line),
    })}`,
  windsurf: fileSchemeLink("windsurf"),
  zed: fileSchemeLink("zed"),
};

export function editorUrl(
  editor: EditorId,
  {
    absolutePath,
    column,
    line,
  }: Pick<SourceFile, "absolutePath" | "column" | "line">
): string {
  return EDITOR_LINKS[editor](absolutePath, line ?? 1, (column ?? 0) + 1);
}
