import { RETOUCHE_PACKAGE } from "../../../../../protocol";
import type { Live, LiveListener } from "../../../live";
import { DownloadButton } from "../download-button";
import { CodeForm } from "./code-form";
import { CopyButton } from "./copy-button";

export const WHERE_NAME = "Where it goes";
export const AGENT_NAME = "Send to my coding agent";
export const DISCONNECT_NAME = "Disconnect";
export const COPY_COMMAND_NAME = "Copy command";

const RUN = `npx ${RETOUCHE_PACKAGE}`;

export function listenCommand(): string {
  return `${RUN} listen ${window.location.origin}`;
}

function Command({ copied, text }: { copied?: string; text: string }) {
  return (
    <div className="dt-live-command">
      <code>{text}</code>
      <CopyButton name={COPY_COMMAND_NAME} text={copied ?? text} />
    </div>
  );
}

/** What always works, in every browser: no connection to this computer is needed. */
function ByFile({ live: { actions, session } }: { live: Live }) {
  // A new session has an empty id until the browser has stored it: before that, there is no file.
  const id = session?.id ?? "";
  return (
    <div className="dt-live-by-file">
      <p>
        {id === ""
          ? "A file always works: record, download the file here, then run this in your project."
          : "A file always works: download it, then run this in your project."}
      </p>
      {id !== "" && (
        <DownloadButton
          onDownload={async () => {
            await actions.download(id);
          }}
        />
      )}
      {/* A shell would read the placeholder as a redirection, so the file's name is left to add. */}
      <Command copied={`${RUN} open `} text={`${RUN} open <file>`} />
    </div>
  );
}

function NothingAnswered() {
  return (
    <div className="dt-live-unreachable" role="alert">
      <p>Nothing answered on this computer. The usual reasons:</p>
      <ol>
        <li>The command isn’t running. Start it, then enter its new code.</li>
        <li>
          Chrome wasn’t allowed to reach this computer. Allow it from the
          address bar, then connect again.
        </li>
        <li>
          You are in Safari, which never allows it. Send the file instead.
        </li>
      </ol>
    </div>
  );
}

function Connected({
  hasAgent,
  onDisconnect,
}: {
  hasAgent: boolean;
  onDisconnect: () => void;
}) {
  return (
    <>
      <p role="status">
        {hasAgent
          ? "Your coding agent is following. What you ask for reaches it right away."
          : "Your project gets what you ask for, but no agent is following yet. Paste yours the prompt your terminal printed."}
      </p>
      <button className="dt-btn" onClick={onDisconnect} type="button">
        <span>{DISCONNECT_NAME}</span>
      </button>
    </>
  );
}

function ConnectSteps({
  listener,
  onConnect,
}: {
  listener: Exclude<LiveListener, { kind: "connected" }>;
  onConnect: Live["actions"]["connect"];
}) {
  const problem = listener.kind === "off" ? listener.problem : null;
  return (
    <>
      {problem === "gone" && (
        <p role="alert">
          The command stopped answering. Run it again, then enter its new code.
        </p>
      )}
      <p>Run this in your project:</p>
      <Command text={listenCommand()} />
      <CodeForm
        isConnecting={listener.kind === "connecting"}
        isWrong={problem === "wrong-code"}
        onConnect={onConnect}
      />
      {problem === "unreachable" && <NothingAnswered />}
    </>
  );
}

export function AgentSection({ live }: { live: Live }) {
  const { actions, listener } = live;
  return (
    <div className="dt-live-agent">
      <section aria-label={AGENT_NAME}>
        <h3>{AGENT_NAME}</h3>
        {listener.kind === "connected" ? (
          <Connected
            hasAgent={listener.hasAgent}
            onDisconnect={actions.disconnect}
          />
        ) : (
          <ConnectSteps listener={listener} onConnect={actions.connect} />
        )}
      </section>
      <ByFile live={live} />
    </div>
  );
}
