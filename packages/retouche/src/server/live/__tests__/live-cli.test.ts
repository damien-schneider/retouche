// @vitest-environment node
import { describe, expect, it } from "vitest";

import { routePath, siteOrigin } from "../live-cli";

describe("the site named on the command line", () => {
  it.each([
    ["https://app.example.com", "https://app.example.com"],
    ["https://APP.example.com:443/", "https://app.example.com"],
    ["http://localhost:3000", "http://localhost:3000"],
  ])("reads %s", (text, value) => {
    expect(siteOrigin(text)).toStrictEqual({ ok: true, value });
  });

  it.each([
    "app.example.com",
    "http://app.example.com",
    "https://app.example.com/pricing",
    "https://user:pass@app.example.com",
    "https://app.example.com/?a=1",
    "file:///etc",
  ])("refuses %s", (text) => {
    expect(siteOrigin(text)).toMatchObject({ ok: false });
  });
});

describe("the path of the app's route", () => {
  it("drops the slash at the end", () => {
    expect(routePath("https://a.example", "/api/live/")).toStrictEqual({
      ok: true,
      value: "/api/live",
    });
  });

  it.each(["//evil.example/api", "https://evil.example/api", "api", "/a?b=1"])(
    "refuses %s, where the token would go",
    (path) => {
      expect(routePath("https://a.example", path)).toMatchObject({ ok: false });
    }
  );
});
