import {
  EDITOR_SCHEMES,
  type EditorId,
  type SourceFile,
  type VoiceSite,
} from "../../protocol";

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
  cursor: fileSchemeLink(EDITOR_SCHEMES.cursor),
  vscode: fileSchemeLink(EDITOR_SCHEMES.vscode),
  webstorm: (absolutePath, line, column) =>
    `${EDITOR_SCHEMES.webstorm}://open?${new URLSearchParams({
      column: String(column),
      file: absolutePath,
      line: String(line),
    })}`,
  windsurf: fileSchemeLink(EDITOR_SCHEMES.windsurf),
  zed: fileSchemeLink(EDITOR_SCHEMES.zed),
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

export function siteEditorUrl(
  editor: EditorId | null,
  site: VoiceSite | null
): string | null {
  if (editor === null || site === null) {
    return null;
  }
  const { absolutePath, line } = site;
  return absolutePath === null
    ? null
    : editorUrl(editor, { absolutePath, column: null, line });
}
