import { cleanup, render } from "@testing-library/react";
import { forwardRef, memo } from "react";
import { afterEach, describe, expect, it, onTestFinished } from "vitest";

import { compileConfig } from "../../rules/find-overrides";
import { scanOverrides } from "./scan-overrides";

afterEach(cleanup);

const Field = memo(
  forwardRef<HTMLElement, { className?: string }>(function Field(
    { className },
    ref
  ) {
    return (
      <span className={className} ref={ref}>
        Email
      </span>
    );
  })
);
Field.displayName = "Field";

const Price = memo(
  function Price({ className }: { className?: string }) {
    return <span className={className}>Free</span>;
  },
  (before, after) => before.className === after.className
);

function FieldGroup() {
  return <Field className="text-xs" />;
}

describe("components memo gives a wrapper of their own", () => {
  const components = ["Field", "Price", "FieldGroup"];
  const wrapped = { components, config: compileConfig({ components }) };

  it("reports a memoized forwardRef and a memo with its own compare once, with their call sites", () => {
    render(
      <main>
        <Field className="text-lg" />
        <Price className="font-bold" />
      </main>
    );
    const found = scanOverrides(wrapped);

    expect(found.map(({ component }) => component)).toStrictEqual([
      "Field",
      "Price",
    ]);
    expect(found.map(({ site }) => site)).toStrictEqual([
      expect.stringContaining("renamed-components.test.tsx"),
      expect.stringContaining("renamed-components.test.tsx"),
    ]);
  });

  it("trusts one the design system composes itself", () => {
    render(<FieldGroup />);
    expect(scanOverrides(wrapped)).toStrictEqual([]);
  });
});

function Heading2({ className }: { className?: string }) {
  return <h2 className={className}>Plans</h2>;
}
function Heading22({ className }: { className?: string }) {
  return <h3 className={className}>Usage</h3>;
}
const namesWatching = (components: string[]) =>
  scanOverrides({ components, config: compileConfig({ components }) }).map(
    ({ component }) => component
  );

function servedByBun() {
  const script = document.createElement("script");
  script.src = "/_bun/client/index.js";
  script.type = "text/plain";
  document.head.append(script);
  onTestFinished(() => {
    script.remove();
  });
}

describe("components Bun renames in its bundle", () => {
  const page = (
    <main>
      <Heading2 className="text-lg" />
      <Heading22 className="text-lg" />
    </main>
  );

  it("reports them under the name the config watches", () => {
    servedByBun();
    render(page);
    expect(namesWatching(["Heading"])).toStrictEqual(["Heading", "Heading"]);
  });

  it("tells a component whose own name ends in a digit from its neighbour", () => {
    servedByBun();
    render(page);
    expect(namesWatching(["Heading", "Heading2"])).toStrictEqual([
      "Heading2",
      "Heading2",
    ]);
  });

  it("matches exact names only on a page Bun does not serve", () => {
    render(page);
    expect(namesWatching(["Heading"])).toStrictEqual([]);
  });
});
