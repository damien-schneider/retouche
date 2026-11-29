import type { ReactNode } from "react";

import type { RouteProbe } from "./dev-route";

export const ROUTE_FIXES: Record<
  Exclude<RouteProbe["kind"], "ready">,
  ReactNode
> = {
  missing: (
    <>
      Add <code>retouche()</code> to your Vite plugins, or the{" "}
      <code>retouche-dev/next</code> route, then restart the dev server.
    </>
  ),
  outdated: "Restart the dev server: it runs another version of Retouche.",
  unpaired: (
    <>
      This page couldn’t pair with the dev server: open it on the machine
      running the server, and let a Content-Security-Policy connect to{" "}
      <code>http://127.0.0.1:*</code>.
    </>
  ),
};
