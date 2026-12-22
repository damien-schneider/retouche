import { describe, expect, it } from "vitest";

import { editorUrl } from "./editor-url";

describe(editorUrl, () => {
  it("opens a Windows path the way VS Code expects it", () => {
    expect(
      editorUrl("vscode", {
        absolutePath: String.raw`C:\My Repo\src\App.tsx`,
        column: 3,
        line: 12,
      })
    ).toBe("vscode://file/C:/My%20Repo/src/App.tsx:12:4");
  });

  it("opens a POSIX path unchanged", () => {
    expect(
      editorUrl("cursor", {
        absolutePath: "/Users/me/src/App.tsx",
        column: 3,
        line: 12,
      })
    ).toBe("cursor://file/Users/me/src/App.tsx:12:4");
  });

  it("keeps a folder named with # or ? whole", () => {
    expect(
      editorUrl("zed", {
        absolutePath: "/Users/me/C#/what?/App.tsx",
        column: 0,
        line: 1,
      })
    ).toBe("zed://file/Users/me/C%23/what%3F/App.tsx:1:1");
  });

  it("opens WebStorm through its own open link", () => {
    expect(
      editorUrl("webstorm", {
        absolutePath: "/Users/me/C#/App.tsx",
        column: 3,
        line: 12,
      })
    ).toBe(
      "webstorm://open?column=4&file=%2FUsers%2Fme%2FC%23%2FApp.tsx&line=12"
    );
  });
});
