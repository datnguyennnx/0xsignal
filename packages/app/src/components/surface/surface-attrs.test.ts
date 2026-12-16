/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { ALL_SURFACE_ROLES, resolveSurfaceRole, type Material, type SurfaceRole } from "./role";
import { surfaceAttrs, type SurfaceAttrs } from "./surface-attrs";
import { assertSurfacePaint } from "./paint-guard";
import type { SurfaceProps } from "./surface";

type Expect<T extends true> = T;
type Rejected<T, U> = [T] extends [U] ? false : true;

const ROLE_TABLE = [
  ["page", false, false],
  ["pane", false, true],
  ["card", false, true],
  ["control", false, true],
  ["well", false, true],
  ["overlay", true, true],
  ["chrome", true, true],
  ["pill", true, true],
] as const satisfies readonly (readonly [SurfaceRole, boolean, boolean])[];

describe("role resolution", () => {
  test("keeps glass and light as independent flags", () => {
    for (const [role, glass, light] of ROLE_TABLE) {
      const recipe = resolveSurfaceRole(role);

      expect({ role: recipe.role, glass: recipe.glass, light: recipe.light }).toEqual({
        role,
        glass,
        light,
      });
    }
  });

  test("gives a material and a backdrop only to glass", () => {
    for (const role of ALL_SURFACE_ROLES) {
      const recipe = resolveSurfaceRole(role);

      if (recipe.glass) {
        expect(typeof recipe.material).toBe("string");
        expect(recipe.blur).toBe(true);
      } else {
        expect(recipe.blur).toBe(false);
      }
    }
  });

  test("emits the deepest attrs for overlay", () => {
    expect(surfaceAttrs({ role: "overlay" })).toEqual({
      "data-role": "overlay",
      "data-light": "true",
      "data-material": "thick",
      "data-elevation": 2,
    });
  });
});

describe("surfaceAttrs", () => {
  test("separates content by light, never by a material", () => {
    expect(surfaceAttrs({ role: "card" })).toEqual({
      "data-role": "card",
      "data-light": "true",
    });
  });

  test("leaves the page canvas out of the light rig", () => {
    expect(surfaceAttrs({ role: "page" })).toEqual({ "data-role": "page" });
  });

  test("emits exactly the four glass attributes", () => {
    expect(Object.keys(surfaceAttrs({ role: "pill" })).sort()).toEqual([
      "data-elevation",
      "data-light",
      "data-material",
      "data-role",
    ]);
  });

  test("emits no kind attribute that would collide with a product view marker", () => {
    for (const role of ALL_SURFACE_ROLES) {
      expect(Object.keys(surfaceAttrs({ role }))).not.toContain("data-surface");
    }
  });

  test("downgrades glass nested in an overlay to light-only content", () => {
    expect(surfaceAttrs({ role: "chrome", nested: true })).toEqual({
      "data-role": "chrome",
      "data-light": "true",
    });
  });

  test("paints a solid overlay as light-only content under the overlay role", () => {
    expect(surfaceAttrs({ role: "overlay", solid: true })).toEqual({
      "data-role": "overlay",
      "data-light": "true",
    });
  });

  test("rejects a bare ARIA role as a surface role", () => {
    type NoRoleAsSurface = Rejected<{ role: "card" }, SurfaceProps>;
    const noRoleAsSurface: Expect<NoRoleAsSurface> = true;

    expect(noRoleAsSurface).toBe(true);
  });

  test("requires an explicit surface role", () => {
    type SurfaceRoleRequired = Rejected<{ surfaceRole?: undefined }, SurfaceProps>;
    const surfaceRoleRequired: Expect<SurfaceRoleRequired> = true;

    expect(surfaceRoleRequired).toBe(true);
  });
});

describe("paint guard", () => {
  test("rejects paint class names", () => {
    expect(() => assertSurfacePaint("p-2 bg-red-500", undefined)).toThrow(/layout-only/);
  });

  test("accepts semantic focus markers", () => {
    for (const marker of [
      "focus-peer",
      "focus-inset",
      "focus-has",
      "focus-within",
      "focus-delegated",
    ]) {
      expect(() => assertSurfacePaint(`motion-control ${marker}`, undefined)).not.toThrow();
    }
  });

  test("rejects paint utilities at the utility position", () => {
    for (const className of [
      "ring-2",
      "bg-primary",
      "shadow-(--selected-shadow)",
      "hover:bg-primary/80",
      "peer-aria-[invalid=true]:shadow-[inset_0_0_0_var(--focus-width)_var(--destructive)]!",
    ]) {
      expect(() => assertSurfacePaint(className, undefined)).toThrow(/layout-only/);
    }
  });

  test("rejects inline paint", () => {
    expect(() => assertSurfacePaint(undefined, { backgroundColor: "red" })).toThrow(/inline paint/);
    expect(() => assertSurfacePaint(undefined, { boxShadow: "0 0 0 1px red" })).toThrow(
      /inline paint/,
    );
  });

  test("allows layout-only classes and styles", () => {
    expect(() => assertSurfacePaint("flex p-2", { zIndex: 3 })).not.toThrow();
  });

  test("rejects backdrop and glass paint on a content surface", () => {
    expect(() => assertSurfacePaint("backdrop-blur-xl", undefined, "card")).toThrow(
      /layout-only|glass paint/,
    );
    for (const className of [
      "[--glass-pill-fill:var(--material-thin-fill)]",
      "[--material-thin-backdrop:blur(8px)]",
    ]) {
      expect(() => assertSurfacePaint(className, undefined, "card")).toThrow(/glass paint/);
    }
  });

  test("allows the light rig and content tokens on a content surface", () => {
    for (const className of [
      "[--l-x:0.4]",
      "[--light-sun-elevation:40deg]",
      "[--content-occlusion:0_0_red]",
    ]) {
      expect(() => assertSurfacePaint(className, undefined, "control")).not.toThrow();
    }
  });

  test("leaves glass paint to the glass roles", () => {
    for (const role of ["chrome", "pill", "overlay"] as const) {
      expect(() =>
        assertSurfacePaint("[--material-thin-backdrop:blur(8px)]", undefined, role),
      ).not.toThrow();
    }
  });
});

describe("surface contract types", () => {
  test("exposes only the role API", () => {
    type NoDim = "dim" extends keyof SurfaceProps ? false : true;
    type NoOverMedia = "overMedia" extends keyof SurfaceProps ? false : true;
    type NoMaterial = "material" extends keyof SurfaceProps ? false : true;
    type NoThicknessProp = "thickness" extends keyof SurfaceProps ? false : true;
    type NoThicknessAttr = "data-thickness" extends keyof SurfaceAttrs ? false : true;
    type NoKindAttr = "data-surface" extends keyof SurfaceAttrs ? false : true;
    type NoClass = "className" extends keyof SurfaceAttrs ? false : true;
    type MaterialsAreOneScale = Rejected<
      "glass" | "frost" | "plate" | "solid" | "none" extends Material ? true : false,
      true
    >;

    const noDim: Expect<NoDim> = true;
    const noOverMedia: Expect<NoOverMedia> = true;
    const noMaterial: Expect<NoMaterial> = true;
    const noThicknessProp: Expect<NoThicknessProp> = true;
    const noThicknessAttr: Expect<NoThicknessAttr> = true;
    const noKindAttr: Expect<NoKindAttr> = true;
    const noClass: Expect<NoClass> = true;
    const materialsAreOneScale: Expect<MaterialsAreOneScale> = true;

    expect(
      noDim &&
        noOverMedia &&
        noMaterial &&
        noThicknessProp &&
        noThicknessAttr &&
        noKindAttr &&
        noClass &&
        materialsAreOneScale,
    ).toBe(true);
  });
});
