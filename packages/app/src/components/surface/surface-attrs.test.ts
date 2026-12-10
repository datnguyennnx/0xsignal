/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { resolveSurfaceRole, type Elevation, type Material, type SurfaceRole } from "./role";
import { surfaceAttrs, type SurfaceAttrs } from "./surface-attrs";
import { assertSurfacePaint } from "./paint-guard";
import type { SurfaceProps } from "./surface";

type Expect<T extends true> = T;
type Rejected<T, U> = [T] extends [U] ? false : true;

const ROLE_TABLE = [
  ["page", "opaque", 0, false],
  ["pane", "thin", 0, true],
  ["card", "regular", 1, true],
  ["control", "chrome", 1, false],
  ["well", "opaque", 0, false],
  ["overlay", "thick", 2, true],
] as const satisfies readonly (readonly [SurfaceRole, Material, Elevation, boolean])[];

describe("role resolution", () => {
  test("maps every role to its material, elevation and blur", () => {
    for (const [role, material, elevation, blur] of ROLE_TABLE) {
      expect(resolveSurfaceRole(role)).toEqual({ role, material, elevation, blur });
    }
  });

  test("keeps control on chrome without blur", () => {
    const control = resolveSurfaceRole("control");

    expect(control.material).toBe("chrome");
    expect(control.blur).toBe(false);
  });

  test("emits the deepest attrs for overlay", () => {
    expect(surfaceAttrs({ role: "overlay" })).toEqual({
      "data-role": "overlay",
      "data-material": "thick",
      "data-elevation": 2,
    });
  });
});

describe("surfaceAttrs", () => {
  test("maps a role to its material attributes", () => {
    expect(surfaceAttrs({ role: "card" })).toEqual({
      "data-role": "card",
      "data-material": "regular",
      "data-elevation": 1,
    });
  });

  test("emits exactly the three surface attributes", () => {
    expect(Object.keys(surfaceAttrs({ role: "overlay" })).sort()).toEqual([
      "data-elevation",
      "data-material",
      "data-role",
    ]);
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
});

describe("surface contract types", () => {
  test("exposes only the role API", () => {
    type NoDim = "dim" extends keyof SurfaceProps ? false : true;
    type NoOverMedia = "overMedia" extends keyof SurfaceProps ? false : true;
    type NoMaterial = "material" extends keyof SurfaceProps ? false : true;
    type NoThicknessProp = "thickness" extends keyof SurfaceProps ? false : true;
    type NoThicknessAttr = "data-thickness" extends keyof SurfaceAttrs ? false : true;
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
    const noClass: Expect<NoClass> = true;
    const materialsAreOneScale: Expect<MaterialsAreOneScale> = true;

    expect(
      noDim &&
        noOverMedia &&
        noMaterial &&
        noThicknessProp &&
        noThicknessAttr &&
        noClass &&
        materialsAreOneScale,
    ).toBe(true);
  });
});
