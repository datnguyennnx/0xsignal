/// <reference types="bun-types" />
import "../../test/setup";
import { describe, expect, test } from "bun:test";

import { isNavActive, resolveRouteTitle } from "./nav-active";
import { defaultInstrumentPath } from "./route-registry";

describe("resolveRouteTitle", () => {
  test("the root path resolves through the catch-all route", () => {
    expect(resolveRouteTitle("/")).toBe("Not Found");
  });

  test("an exact route resolves to its route title", () => {
    expect(resolveRouteTitle("/calendar")).toBe("Calendar");
    expect(resolveRouteTitle("/search")).toBe("Search");
    expect(resolveRouteTitle("/settings")).toBe("Settings");
  });

  test("a nested trade route resolves to the active nav label", () => {
    expect(resolveRouteTitle(defaultInstrumentPath())).toBe("Trade");
  });

  test("an unknown path resolves to the catch-all title", () => {
    expect(resolveRouteTitle("/missing")).toBe("Not Found");
  });

  test("a trailing slash keeps the same title", () => {
    expect(resolveRouteTitle("/calendar/")).toBe("Calendar");
    expect(resolveRouteTitle(`${defaultInstrumentPath()}/`)).toBe("Trade");
  });

  test("the nav label wins over the nested route's own title", () => {
    expect(resolveRouteTitle("/whales/0xabc")).toBe("Whales");
  });
});

describe("isNavActive", () => {
  test("a nav item matches its exact path and its nested paths", () => {
    expect(isNavActive("/portfolio", "/portfolio")).toBe(true);
    expect(isNavActive("/portfolio/whales", "/portfolio")).toBe(true);
  });

  test("a longer nav path is not active on its shorter prefix", () => {
    expect(isNavActive("/portfolio", "/portfolio/whales")).toBe(false);
  });

  test("a shared string prefix without a segment boundary is not active", () => {
    expect(isNavActive("/portfolio-archive", "/portfolio")).toBe(false);
  });
});
