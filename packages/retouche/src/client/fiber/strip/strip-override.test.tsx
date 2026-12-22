import "../../../instrument";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  type CSSProperties,
  forwardRef,
  memo,
  type ReactNode,
  useState,
} from "react";
import { afterEach, describe, expect, it, onTestFinished } from "vitest";

import { compileConfig } from "../../../rules/find-overrides";
import Layer from "../../layer";
import { openButton, overlay } from "../../testing/layer-page";
import { type OverrideInstance, scanOverrides } from "../scan-overrides";
import { measureOverride, stripOverride } from "./strip-override";

const components = ["Text"];
const config = compileConfig({ components });

function Text({
  children,
  className,
  style,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <p
      className={`text-gray-900 text-sm ${className ?? ""}`.trim()}
      style={{ fontSize: "14px", fontWeight: 400, ...style }}
    >
      {children}
    </p>
  );
}

afterEach(cleanup);

function overriddenText(): OverrideInstance {
  const [instance] = scanOverrides({ components, config });
  if (!instance) {
    throw new Error("Expected one overridden Text");
  }
  return instance;
}

describe("measuring what a call-site override replaces", () => {
  it("reads the element with and without the override", () => {
    render(
      <Text className="mt-4 text-lg" style={{ fontWeight: 700 }}>
        Pricing
      </Text>
    );

    const measurement = measureOverride(overriddenText());

    expect(measurement).toStrictEqual({
      afterClasses: ["text-gray-900", "text-sm", "mt-4", "text-lg"],
      beforeClasses: ["text-gray-900", "text-sm", "mt-4"],
      readings: [
        {
          after: "14px",
          before: "14px",
          group: "font-size",
          property: "font-size",
        },
        {
          after: "700",
          before: "400",
          group: "font-weight",
          property: "font-weight",
        },
      ],
    });
  });

  it("leaves the page exactly as the app rendered it", () => {
    render(<Text className="text-lg">Pricing</Text>);

    measureOverride(overriddenText());

    expect(screen.getByText("Pricing").className).toBe(
      "text-gray-900 text-sm text-lg"
    );
  });

  it("previews the component without the override until released", () => {
    render(<Text className="text-lg font-bold">Pricing</Text>);

    const rendered = screen.getByText("Pricing").className;
    const release = stripOverride(overriddenText());
    const duringPreview = screen.getByText("Pricing").className;
    release();

    expect(duringPreview).toBe("text-gray-900 text-sm");
    expect(screen.getByText("Pricing").className).toBe(rendered);
  });
});

const LABEL_SIZES = { lg: "20px", sm: "12px" } as const;

function Label({
  children,
  fz,
  sx,
}: {
  children: ReactNode;
  fz?: keyof typeof LABEL_SIZES;
  sx?: CSSProperties;
}) {
  return (
    <span
      style={{
        fontSize: fz === undefined ? "14px" : LABEL_SIZES[fz],
        fontWeight: 400,
        ...sx,
      }}
    >
      {children}
    </span>
  );
}

const labelOptions = {
  components: ["Label"],
  config: compileConfig({
    components: ["Label"],
    props: { fz: "font-size", sx: "style" },
  }),
};

function overriddenLabel(): OverrideInstance {
  const [instance] = scanOverrides(labelOptions);
  if (!instance) {
    throw new Error("Expected one overridden Label");
  }
  return instance;
}

describe("measuring an override set through a library's props", () => {
  it("reads the element with and without the props", () => {
    render(
      <Label fz="lg" sx={{ fontWeight: 700, marginTop: 4 }}>
        Pricing
      </Label>
    );

    expect(measureOverride(overriddenLabel()).readings).toStrictEqual([
      {
        after: "20px",
        before: "14px",
        group: "font-size",
        property: "font-size",
      },
      {
        after: "700",
        before: "400",
        group: "font-weight",
        property: "font-weight",
      },
    ]);
  });

  it("previews the element without them, keeping what is not type, until released", () => {
    render(
      <Label fz="lg" sx={{ fontWeight: 700, marginTop: 4 }}>
        Pricing
      </Label>
    );
    const rendered = screen.getByText("Pricing").style.cssText;

    const release = stripOverride(overriddenLabel());
    const duringPreview = screen.getByText("Pricing").style.cssText;
    release();

    expect(duringPreview).toBe(
      "font-size: 14px; font-weight: 400; margin-top: 4px;"
    );
    expect(screen.getByText("Pricing").style.cssText).toBe(rendered);
  });
});

function classesBeforeEachChange(element: Element): string[] {
  const classes: string[] = [];
  const observer = new MutationObserver((records) => {
    classes.push(...records.map(({ oldValue }) => oldValue ?? ""));
  });
  observer.observe(element, {
    attributeFilter: ["class"],
    attributeOldValue: true,
  });
  return classes;
}

function Headline() {
  const [size, setSize] = useState("text-lg");
  return (
    <>
      <button
        onClick={() => {
          setSize("text-xl");
        }}
        type="button"
      >
        Enlarge
      </button>
      <Text className={size}>Pricing</Text>
    </>
  );
}

describe("previewing a component while the app renders", () => {
  it("keeps what the app rendered during the preview once released", () => {
    render(<Headline />);
    const release = stripOverride(overriddenText());
    fireEvent.click(screen.getByRole("button", { name: "Enlarge" }));
    release();

    expect(screen.getByText("Pricing").className).toBe(
      "text-gray-900 text-sm text-xl"
    );
  });
});

const Note = memo(
  forwardRef<HTMLElement, { className?: string }>(function Note(
    { className },
    ref
  ) {
    return (
      <small className={`text-sm ${className ?? ""}`.trim()} ref={ref}>
        Billed yearly
      </small>
    );
  })
);
Note.displayName = "Note";

describe("previewing a component memo wraps around a forwardRef", () => {
  it("strips the override and puts it back", () => {
    render(<Note className="text-lg" />);
    const [note] = scanOverrides({
      components: ["Note"],
      config: compileConfig({ components: ["Note"] }),
    });
    if (!note) {
      throw new Error("Expected one overridden Note");
    }
    const release = stripOverride(note);
    const duringPreview = screen.getByText("Billed yearly").className;
    release();

    expect(duringPreview).toBe("text-sm");
    expect(screen.getByText("Billed yearly").className).toBe("text-sm text-lg");
  });
});

describe("a page where another tool registered a renderer first", () => {
  it("still measures through the renderer that drew the element", () => {
    const { renderers } = window.__REACT_DEVTOOLS_GLOBAL_HOOK__ ?? {};
    const known = [...(renderers ?? [])];
    const [, reactDom] = known[0] ?? [];
    if (!renderers || !reactDom) {
      throw new Error("Expected React to register its renderer");
    }
    renderers.clear();
    renderers.set(-1, {
      ...reactDom,
      overrideProps: () => {
        throw new Error("Not this renderer's fiber");
      },
    });
    for (const [id, renderer] of known) {
      renderers.set(id, renderer);
    }
    onTestFinished(() => {
      renderers.delete(-1);
    });
    render(<Text className="text-lg">Pricing</Text>);

    expect(measureOverride(overriddenText()).beforeClasses).toStrictEqual([
      "text-gray-900",
      "text-sm",
    ]);
  });
});

describe("measuring the overview while the page changes", () => {
  it("leaves a call site alone when only another one changes", async () => {
    render(
      <>
        <Text className="font-bold">Plans</Text>
        <Headline />
        <Layer config={{ components }} />
      </>
    );
    const panel = await waitFor(overlay);
    fireEvent.click(openButton(panel));
    const row = await within(panel).findByRole("button", { name: /Pricing/ });
    await within(row).findByText("text-sm");
    const plans = classesBeforeEachChange(screen.getByText("Plans"));
    const pricing = classesBeforeEachChange(screen.getByText("Pricing"));

    fireEvent.click(screen.getByRole("button", { name: "Enlarge" }));

    await waitFor(() => {
      expect(pricing).toContain("text-gray-900 text-sm");
    });
    expect(plans).toStrictEqual([]);
  });
});
