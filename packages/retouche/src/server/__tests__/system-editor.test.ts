// @vitest-environment node
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { editorChoice, pickEditor } from "../editor/system-editor";

const XCODE = "com.apple.dt.Xcode";
const ZED = "dev.zed.Zed";
const VSCODE = "com.microsoft.VSCode";

describe("the editor code opens in when none is set", () => {
  it("is the installed editor the system opens .tsx files with", () => {
    const installed = new Map([
      ["vscode", VSCODE],
      ["zed", ZED],
    ] as const);
    expect(pickEditor({ installed, sourceApp: ZED })).toBe("zed");
  });

  it("is the first installed editor when .tsx files open in another app", () => {
    const installed = new Map([
      ["cursor", "com.todesktop.230313mzl4w4u92"],
      ["zed", ZED],
    ] as const);
    expect(pickEditor({ installed, sourceApp: XCODE })).toBe("cursor");
  });

  it("stays VS Code when the system shows no editor", () => {
    expect(pickEditor({ installed: new Map(), sourceApp: XCODE })).toBe(
      "vscode"
    );
  });
});

// Names Zed for the zed scheme alone, on a line of its own for osascript and per call for xdg-mime.
const SLOW_SYSTEM = `#!/bin/sh
sleep 1.5
case "$0:$*" in
  *osascript:*) printf '\\n\\n\\n\\n\\n${ZED}\\n' ;;
  *x-scheme-handler/zed) echo zed.desktop ;;
esac
`;

// Windows asks reg.exe, which no script on PATH stands in for.
describe.skipIf(process.platform === "win32")(
  "asking a system that misbehaves which editors it has",
  () => {
    let bin: string;

    beforeEach(() => {
      bin = mkdtempSync(join(tmpdir(), "retouche-editor-"));
      vi.stubEnv("PATH", `${bin}${delimiter}${process.env.PATH ?? ""}`);
    });

    afterEach(() => {
      vi.unstubAllEnvs();
      rmSync(bin, { force: true, recursive: true });
    });

    it("answers VS Code within about a second, then the real editor once known", async () => {
      for (const command of ["osascript", "xdg-mime"]) {
        writeFileSync(join(bin, command), SLOW_SYSTEM, { mode: 0o755 });
      }
      const editor = editorChoice(null);

      await expect(editor()).resolves.toBe("vscode");
      await vi.waitFor(
        async () => {
          await expect(editor()).resolves.toBe("zed");
        },
        { timeout: 4000 }
      );
    });

    it("answers VS Code when the command cannot be started", async () => {
      for (const command of ["osascript", "xdg-mime"]) {
        symlinkSync(join(bin, command), join(bin, command));
      }

      await expect(editorChoice(null)()).resolves.toBe("vscode");
    });
  }
);
