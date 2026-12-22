import { useEffect, useState } from "react";

import type { EditorId } from "../../protocol";
import { DevRouteError, type SourceRequest } from "../route/dev-route";
import { PairingBlockedError } from "../route/pairing-blocked-error";
import { EditorIcon } from "../shell/icons";
import { editorUrl } from "./editor-url";
import { type CodeFile, readSourceFile } from "./mapped/mapped-source";
import { SourcePath } from "./source-path";
import { type CodeMarks, readSource } from "./source-reading";
import { SourceView } from "./source-view";

type SourceState =
  | { kind: "failed"; message: string }
  | { kind: "loading" }
  | { file: CodeFile; fileName: string; kind: "ready" };

interface LoadedSource {
  request: SourceRequest;
  state: SourceState;
}

const LOADING: SourceState = { kind: "loading" };
const UNANSWERED =
  "The dev server didn’t answer. Check that it is running, then come back to this page.";

async function readSourceState(request: SourceRequest): Promise<SourceState> {
  try {
    const file = await readSourceFile(request);
    return { file, fileName: request.fileName, kind: "ready" };
  } catch (error) {
    const isExplained =
      error instanceof DevRouteError || error instanceof PairingBlockedError;
    return {
      kind: "failed",
      message: isExplained ? error.message : UNANSWERED,
    };
  }
}

export function useSourceFile(request: SourceRequest): SourceState {
  const [loaded, setLoaded] = useState<LoadedSource | null>(null);
  useEffect(() => {
    let isCurrent = true;
    let hasFailed = false;
    const load = async () => {
      hasFailed = false;
      const state = await readSourceState(request);
      if (isCurrent) {
        hasFailed = state.kind === "failed";
        setLoaded({ request, state });
      }
    };
    const onFocus = () => {
      if (hasFailed) {
        void load();
      }
    };
    void load();
    window.addEventListener("focus", onFocus);
    return () => {
      isCurrent = false;
      window.removeEventListener("focus", onFocus);
    };
  }, [request]);
  if (loaded?.request === request) {
    return loaded.state;
  }
  const shown = loaded?.state;
  return shown?.kind === "ready" && shown.fileName === request.fileName
    ? shown
    : LOADING;
}

export const EDITOR_NAME = "Open in editor";

function EditorLink({ href, title }: { href: string; title: string }) {
  return (
    <a aria-label={EDITOR_NAME} className="icon-btn" href={href} title={title}>
      <EditorIcon />
    </a>
  );
}

export function CodeHead({
  editor,
  file,
}: {
  editor: EditorId | null;
  file: CodeFile;
}) {
  const { absolutePath, column, line, path } = file;
  return (
    <div className="dt-code-head">
      <SourcePath line={line} path={path} />
      {editor !== null && absolutePath !== null && (
        <EditorLink
          href={editorUrl(editor, { absolutePath, column, line })}
          title={EDITOR_NAME}
        />
      )}
    </div>
  );
}

export function CodePanel({
  editor,
  marks,
  request,
}: {
  editor: EditorId | null;
  marks: CodeMarks;
  request: SourceRequest;
}) {
  const state = useSourceFile(request);
  if (state.kind === "loading") {
    return <p className="dt-status">Opening the file…</p>;
  }
  if (state.kind === "failed") {
    return <p className="dt-error">{state.message}</p>;
  }
  const { file } = state;
  return (
    <>
      <CodeHead editor={editor} file={file} />
      <SourceView
        key={`${file.path}:${file.line}`}
        marks={marks}
        reading={readSource(file, marks)}
      />
    </>
  );
}
