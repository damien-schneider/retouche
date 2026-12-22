import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { elementStack, fakeFiber, site } from "../fiber/fake-fibers";
import { network } from "../testing/network";
import { creationSite } from "./element-source";

function Page() {
  return null;
}
function Button() {
  return null;
}

describe("a module Vite serves under an encoded name", () => {
  it.each(["My Card.tsx", "Café.tsx", "C# notes.tsx", "100% off.tsx"])(
    "names the file as it is on disk: %s",
    async (name) => {
      const url = `http://localhost:5173/src/${encodeURIComponent(name)}`;
      const sourceMap = JSON.stringify({
        mappings: "AAAA",
        names: [],
        sources: [name],
        version: 3,
      });
      network.use(
        http.get(
          "http://localhost:5173/src/*",
          () =>
            new HttpResponse(
              `render();\n//# sourceMappingURL=data:application/json;base64,${Buffer.from(sourceMap).toString("base64")}`
            )
        ),
        http.all("*", () => new HttpResponse(null, { status: 404 }))
      );
      const page = fakeFiber({
        createdAt: site("/repo/src/app.tsx", 4),
        type: Page,
      });
      const button = fakeFiber({
        createdWith: elementStack(
          "exports.jsx (http://localhost:5173/deps/react.js:1:1)",
          `Page (${url}:1:5)`,
          "Object.react_stack_bottom_frame (http://localhost:5173/deps/react-dom.js:9:9)"
        ),
        owner: page,
        parent: page,
        type: Button,
      });

      await expect(creationSite(button)).resolves.toMatchObject({
        request: { fileName: `/src/${name}`, line: 1 },
      });
    }
  );
});
