import { describe, expect, it } from "vitest";

import { fakeFiber } from "../fiber/fake-fibers";
import type { ComponentInfo } from "../fiber/react-fiber";
import { componentSite, creationFrame, creationSite } from "./element-source";

const CHUNK = "/repo/.next/dev/server/chunks/ssr/[root-of-the-server]__0j._.js";
const CHUNK_URL =
  "about://React/Server/file:///repo/.next/dev/server/chunks/ssr/%5Broot-of-the-server%5D__0j._.js";
const RUNTIME =
  "http://localhost:3000/_next/static/chunks/node_modules_next_dist_compiled_react-server-dom-turbopack.js";

function stackOf(...lines: string[]): Error {
  const error = new Error("react-stack-top-frame");
  error.stack = lines.join("\n");
  return error;
}

// Safari leaves out the address of a frame React replays from the server.
function safariStack(name: string): Error {
  return stackOf(
    `fakeJSXCallSite@${RUNTIME}:2110:26`,
    `${name}@`,
    `initializeElement@${RUNTIME}:1227:181`
  );
}

function serverComponent(
  name: string,
  written: { by: string; line: number; owner?: ComponentInfo; path?: string }
): ComponentInfo {
  return {
    debugStack: safariStack(written.by),
    env: "Server",
    name,
    owner: written.owner ?? null,
    stack: [
      [written.by, written.path ?? CHUNK, written.line, 264, 12, 1, false],
    ],
  };
}

function writtenOn(line: number, fileName = CHUNK_URL) {
  return {
    kind: "found",
    request: { column: 263, fileName, line, mappedCode: null },
  };
}

function hostOf(owner: ComponentInfo, node: Element) {
  return fakeFiber({
    createdWith: safariStack(owner.name ?? ""),
    node,
    owner,
    type: node.localName,
  });
}

describe("server components in Safari, whose stacks lose the server's addresses", () => {
  it("locates a call site from the stack the server sent", async () => {
    const heading = serverComponent("Heading", { by: "App", line: 22 });

    await expect(creationSite(heading)).resolves.toStrictEqual(writtenOn(22));
  });

  it("tells two call sites of one component apart", () => {
    const first = serverComponent("Heading", { by: "App", line: 15 });
    const second = serverComponent("Heading", { by: "App", line: 22 });
    const again = serverComponent("Heading", { by: "App", line: 22 });

    expect(creationFrame(first)).not.toBe(creationFrame(second));
    expect(creationFrame(again)).toBe(creationFrame(second));
  });

  it("locates the component's own code through a component it writes", async () => {
    const app = serverComponent("App", { by: "Page", line: 68 });
    const heading = serverComponent("Heading", {
      by: "App",
      line: 15,
      owner: app,
    });
    const node = document.createElement("main");
    const main = hostOf(app, node);
    const title = hostOf(heading, document.createElement("h1"));
    Object.assign(title, { _debugInfo: [{ time: 1 }, heading] });
    Object.assign(main, { child: title });

    await expect(
      componentSite({ component: app, node })
    ).resolves.toStrictEqual(writtenOn(15));
  });

  it("never takes React's own runtime for a dependency that wrote the element", async () => {
    const heading = serverComponent("Heading", { by: "App", line: 22 });
    const node = document.createElement("h1");
    const host = hostOf(heading, node);

    await expect(
      componentSite({ component: heading, node })
    ).resolves.toStrictEqual({ kind: "missing" });
    expect(creationFrame(host)).toBeNull();
  });
});

describe("the address of a server file", () => {
  it("is a file URL for a Windows path", async () => {
    const text = serverComponent("Text", {
      by: "Page",
      line: 3,
      path: String.raw`C:\My App\.next\server\page.js`,
    });

    await expect(creationSite(text)).resolves.toStrictEqual(
      writtenOn(
        3,
        "about://React/Server/file:///C:/My%20App/.next/server/page.js"
      )
    );
  });

  it("is read from Firefox's stack when the server sent none", async () => {
    const text = {
      debugStack: stackOf(
        `fakeJSXCallSite@${RUNTIME}:2110:26`,
        `Page@${CHUNK_URL}?3:10:264`,
        `initializeElement@${RUNTIME}:1227:181`
      ),
      name: "Text",
      owner: null,
    };

    await expect(creationSite(text)).resolves.toStrictEqual(
      writtenOn(10, `${CHUNK_URL}?3`)
    );
  });
});
