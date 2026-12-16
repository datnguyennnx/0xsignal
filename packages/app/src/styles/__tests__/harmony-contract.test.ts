/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { resolveSurfaceRole } from "../../components/surface/role";

const read = (name: string): string => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const component = (path: string): string =>
  readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

const source = {
  material: read("tokens.material.css"),
  semantic: read("tokens.semantic.css"),
  paint: read("material.css"),
  scale: read("tokens.scale.css"),
} as const;

const LIGHT_AT = source.material.indexOf(":root,\n  .light {");
const DARK_AT = source.material.indexOf(':is([data-theme="dark"], .dark)');
const SEMANTIC_LIGHT_AT = source.semantic.indexOf(":root,\n.light {");

if ([LIGHT_AT, DARK_AT, SEMANTIC_LIGHT_AT].includes(-1)) throw new Error("contract markers moved");

const shared = source.material.slice(0, LIGHT_AT);
const light = source.material.slice(LIGHT_AT, DARK_AT);
const dark = source.material.slice(DARK_AT);
const semanticShared = source.semantic.slice(0, SEMANTIC_LIGHT_AT);

function declaration(block: string, name: string): string {
  const match = block.match(new RegExp(`${name}\\s*:\\s*([^;]+);`));
  return match?.[1]?.replaceAll(/\s+/g, " ").trim() ?? "";
}

function roleRule(role: string): string {
  const at = source.paint.indexOf(`\n  [data-role="${role}"] {`);
  if (at === -1) return "";
  return source.paint.slice(at, source.paint.indexOf("\n  }", at));
}

const contentSelector =
  ':is([data-role="pane"], [data-role="card"], [data-role="control"], [data-role="well"]),';
const contentAt = source.paint.indexOf(contentSelector);
if (contentAt === -1) throw new Error("content rule moved");
const contentRule = source.paint.slice(contentAt, source.paint.indexOf("\n  }", contentAt));

function layers(value: string): string[] {
  const found: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (char === "," && depth === 0) {
      found.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }
  found.push(value.slice(start).trim());
  return found.filter((entry) => entry.length > 0);
}

const alpha = Number(declaration(shared, "--material-alpha"));

function fillAlpha(block: string, name: string): number {
  const percent = /calc\(([\d.]+)% \* var\(--material-alpha\)\)/.exec(
    declaration(block, name),
  )?.[1];
  return Number(percent) * alpha;
}

function blurK(role: string): number {
  return Number(/--material-blur-k:\s*([\d.]+)/.exec(roleRule(role))?.[1] ?? Number.NaN);
}

const blurBase = Number(declaration(shared, "--material-blur").replace("px", ""));

function rimAlpha(block: string, name: string): number {
  const raw = declaration(block, name);
  return Number(/calc\(([\d.]+) \* var\(--material-edge\)\)/.exec(raw)?.[1] ?? Number.NaN);
}

describe("content and glass live in one light", () => {
  test("seats content with a sub-pixel rim and a fade, never a drawn border", () => {
    expect(contentRule).toContain("border: 0");
    expect(declaration(shared, "--material-occlusion-rim-w")).toBe("0.5px");
    expect(declaration(shared, "--material-occlusion-fade-reach")).toBe("8px");

    const occlusion = declaration(contentRule, "--content-occlusion");
    const seats = layers(occlusion);
    expect(seats.length).toBeGreaterThanOrEqual(2);
    expect(seats.every((layer) => layer.startsWith("inset"))).toBe(true);
    expect(occlusion.match(/color-mix\(/g) ?? []).toHaveLength(2);
    expect(occlusion.match(/transparent/g) ?? []).toHaveLength(2);
    expect(occlusion).toContain("var(--material-rim-occlusion)");
    expect(seats[0]).toContain("var(--material-occlusion-rim-w)");
    expect(seats[1]?.match(/var\(--material-occlusion-fade-reach\)/g) ?? []).toHaveLength(3);

    // The rim is a fraction of the fill's own shade, never an opaque hairline.
    const rimWidth = Number(declaration(shared, "--material-occlusion-rim-w").replace("px", ""));
    expect(rimWidth).toBeLessThan(1);
    expect(occlusion).not.toContain("oklch(");
    expect(occlusion).not.toContain("1px");
  });

  test("lifts content with one ambient and one contact shadow per mode", () => {
    expect(declaration(light, "--content-lift")).toBe(
      "0 1px 2px oklch(0.3 0.004 88.6 / 0.05), 0 12px 28px -22px oklch(0.3 0.004 88.6 / 0.24)",
    );
    expect(declaration(dark, "--content-lift")).toBe(
      "0 1px 2px oklch(0.06 0.003 88.6 / 0.28), 0 14px 32px -26px oklch(0.06 0.003 88.6 / 0.3)",
    );
    expect(layers(declaration(light, "--content-lift"))).toHaveLength(2);
    expect(layers(declaration(dark, "--content-lift"))).toHaveLength(2);

    expect(contentRule).toContain("var(--content-lift)");
    expect(declaration(semanticShared, "--content-shadow")).toBe("var(--content-lift)");
    expect(
      layers(declaration(semanticShared, "--content-occlusion")).length,
    ).toBeGreaterThanOrEqual(2);

    // Directional light stays; the seat adds no second bottom line.
    expect(contentRule).toContain("var(--l-edge)");
    expect(contentRule).toContain("var(--l-drop)");
    expect(contentRule.match(/var\(--content-occlusion\)/g) ?? []).toHaveLength(1);
  });

  test("flattens mobile cards and panes while desktop keeps its light", () => {
    const mobileFlat =
      source.paint.match(
        /\[data-shell="mobile"\] :is\(\[data-role="pane"\], \[data-role="card"\]\)\s*\{[^}]*\}/,
      )?.[0] ?? "";
    expect(mobileFlat).not.toBe("");
    expect(mobileFlat).toContain("--l-edge: 0 0 transparent");
    expect(mobileFlat).toContain("--l-drop: 0 0 transparent");
    expect(mobileFlat).toContain("--content-occlusion: 0 0 transparent");
    expect(mobileFlat).toContain("box-shadow: none");
    expect(mobileFlat).not.toContain("var(--l-drop-shadow)");
    expect(mobileFlat).not.toContain("var(--l-edge-shadow)");
    expect(mobileFlat).not.toContain("--content-lift");

    expect(contentRule).toContain("var(--l-edge)");
    expect(contentRule).toContain("var(--content-occlusion)");
    expect(contentRule).toContain("var(--l-drop)");
    expect(contentRule).toContain("var(--content-lift)");
    expect(roleRule("card")).toContain("--surface-fill: var(--surface-elevated)");
    expect(roleRule("pane")).toContain("--surface-fill: var(--surface-panel)");

    for (const role of ["pill", "chrome", "overlay"]) {
      const mobileRole =
        source.paint.match(
          new RegExp(
            `\\[data-shell="mobile"\\] \\[data-role="${role}"\\]\\[data-material\\]\\s*\\{[^}]*\\}`,
          ),
        )?.[0] ?? "";
      expect(mobileRole).toContain("--surface-backdrop: var(--glass-ref-backdrop)");
      expect(mobileRole).not.toContain("box-shadow: none");
    }
  });

  test("keeps content off glass and the warm highlight on the fill", () => {
    expect(contentRule).toContain("background-color: var(--surface-fill)");
    expect(contentRule).toContain("background-image: var(--surface-light)");
    expect(contentRule).toContain("-webkit-backdrop-filter: none");
    expect(contentRule).toContain("backdrop-filter: none");
    expect(contentRule).not.toContain("var(--surface-backdrop)");
    expect(contentRule).not.toContain("--material-blur-k");

    expect(declaration(semanticShared, "--content-highlight")).toBe("var(--material-rim-top)");
    expect(declaration(light, "--light-sun-tint")).toBe("oklch(1 0 0)");
    expect(declaration(dark, "--light-sun-tint")).toBe("oklch(0.99 0.002 88.6)");

    for (const role of ["pane", "card", "control", "well"] as const) {
      const recipe = resolveSurfaceRole(role);
      expect(recipe.glass).toBe(false);
      expect(recipe.blur).toBe(false);
      expect(roleRule(role)).not.toMatch(/--surface-backdrop:\s*var\(/);
      expect(roleRule(role)).not.toContain("--material-blur-k");
    }
  });

  test("gives chrome a real backdrop and a lifted edge instead of a drawn line", () => {
    expect(declaration(shared, "--material-chrome-backdrop")).toBe("var(--material-backdrop)");
    expect(declaration(shared, "--material-saturate")).toBe("1.4");
    expect(blurK("chrome")).toBe(1.2);
    expect(blurBase * blurK("chrome")).toBeCloseTo(21.6, 5);

    expect(declaration(shared, "--glass-chrome-backdrop")).toBe("var(--material-chrome-backdrop)");
    expect(declaration(shared, "--glass-chrome-fill")).toBe("var(--material-chrome-fill)");
    expect(fillAlpha(light, "--material-chrome-fill")).toBeCloseTo(24.96, 5);
    expect(fillAlpha(dark, "--material-chrome-fill")).toBeCloseTo(19.2, 5);
    expect(fillAlpha(light, "--material-thin-fill")).toBeLessThan(
      fillAlpha(light, "--material-chrome-fill"),
    );

    const edge = declaration(shared, "--material-chrome-edge");
    expect(edge).toContain("inset 0 -0.5px 0 0");
    const fraction = Number(/var\(--material-rim-occlusion\) ([\d.]+)%/.exec(edge)?.[1] ?? 0) / 100;
    expect(fraction * rimAlpha(light, "--material-rim-occlusion")).toBeCloseTo(0.12, 5);
    expect(fraction * rimAlpha(dark, "--material-rim-occlusion")).toBeCloseTo(0.12, 5);

    const shadow = declaration(shared, "--material-chrome-shadow");
    expect(layers(shadow)).toHaveLength(2);
    expect(shadow).toContain("calc(2px * var(--surface-thickness))");
    expect(shadow).toContain("calc(10px * var(--surface-thickness))");
    expect(shadow).toContain("calc(-8px * var(--surface-thickness))");
    expect(shadow).toContain("var(--material-contact) 14%");
    expect(shadow).toContain("calc(18px * var(--surface-thickness))");
    expect(shadow).toContain("calc(40px * var(--surface-thickness))");
    expect(shadow).toContain("calc(-32px * var(--surface-thickness))");
    expect(shadow).toContain("var(--material-contact) 30%");
    expect(shadow).not.toContain("var(--material-rim-bloom)");
  });

  test("declares the chrome backdrop only where the material recipe resolves", () => {
    const rootAt = source.material.indexOf(":root {");
    const rootBlock = source.material.slice(rootAt, source.material.indexOf("\n  }", rootAt));
    expect(rootBlock).not.toContain("--material-chrome-backdrop");

    const scopeAt = source.material.indexOf(":where([data-material], [data-sonner-toast])");
    expect(scopeAt).toBeGreaterThan(-1);
    const scope = source.material.slice(scopeAt, source.material.indexOf("\n  }", scopeAt));
    expect(scope).toContain("--material-chrome-backdrop: var(--material-backdrop);");
  });

  test("routes the alpha dial into the chrome and pill glass fills", () => {
    const percentOf = (block: string, name: string): number =>
      Number(/calc\(([\d.]+)% \* var\(--material-alpha\)\)/.exec(declaration(block, name))?.[1]);

    expect(percentOf(light, "--material-chrome-fill")).toBe(78);
    expect(percentOf(light, "--material-pill-fill")).toBe(55);
    expect(percentOf(dark, "--material-chrome-fill")).toBe(60);
    expect(percentOf(dark, "--material-pill-fill")).toBe(34);

    expect(declaration(shared, "--nav-slot-selected-fill")).toContain("var(--selected-fill)");
    expect(declaration(shared, "--nav-slot-selected-fill")).toContain("var(--glass-pill-fill)");

    for (const [glass, material] of [
      ["--glass-chrome-fill", "--material-chrome-fill"],
      ["--glass-pill-fill", "--material-pill-fill"],
    ] as const) {
      expect(declaration(shared, glass)).toBe(`var(${material})`);
    }

    // The same dial at 0.1 and 1.2 is what the settings sheet bounds; both fills move with it.
    expect(percentOf(light, "--material-chrome-fill") * 0.1).toBeCloseTo(7.8, 5);
    expect(percentOf(light, "--material-chrome-fill") * 1.2).toBeCloseTo(93.6, 5);
    expect(percentOf(light, "--material-pill-fill") * 0.1).toBeCloseTo(5.5, 5);
    expect(percentOf(light, "--material-pill-fill") * 1.2).toBeCloseTo(66, 5);
    expect(percentOf(dark, "--material-chrome-fill") * 0.1).toBeCloseTo(6, 5);
    expect(percentOf(dark, "--material-chrome-fill") * 1.2).toBeCloseTo(72, 5);
    expect(percentOf(dark, "--material-pill-fill") * 0.1).toBeCloseTo(3.4, 5);
    expect(percentOf(dark, "--material-pill-fill") * 1.2).toBeCloseTo(40.8, 5);
  });

  test("keeps the top specular cool white across chrome and pill", () => {
    for (const block of [light, dark]) {
      expect(declaration(block, "--material-rim-ambient")).toMatch(
        /^oklch\(0\.99\d* 0\.002 88\.6\)$/,
      );
    }
    expect(declaration(shared, "--material-specular-cool")).toBe(
      "color-mix(in srgb, var(--material-rim-ambient) 62%, transparent)",
    );
    const pairRule = source.paint.slice(
      source.paint.indexOf(':is([data-role="chrome"], [data-role="pill"]) {'),
    );
    expect(pairRule.slice(0, pairRule.indexOf("\n  }"))).toContain("var(--material-specular-cool)");
  });

  test("makes the pill and the selector one thinner recipe", () => {
    expect(declaration(shared, "--glass-pill-fill")).toBe("var(--material-pill-fill)");
    expect(fillAlpha(light, "--material-pill-fill")).toBeCloseTo(17.6, 5);
    expect(fillAlpha(dark, "--material-pill-fill")).toBeLessThan(
      fillAlpha(dark, "--material-chrome-fill"),
    );
    expect(declaration(shared, "--glass-pill-backdrop")).toBe("var(--material-thin-backdrop)");
    expect(blurK("pill")).toBe(1);
    expect(blurBase * blurK("pill") * 0.7).toBeCloseTo(12.6, 5);
    expect(declaration(shared, "--material-thin-backdrop")).toContain("1.04)");

    const edge = declaration(shared, "--material-pill-edge");
    expect(edge).toContain("inset 0 -0.75px 0 0");
    const fraction = Number(/var\(--material-rim-occlusion\) ([\d.]+)%/.exec(edge)?.[1] ?? 0) / 100;
    expect(fraction * rimAlpha(light, "--material-rim-occlusion")).toBeCloseTo(0.1, 2);
    expect(declaration(shared, "--glass-pill-edge")).toBe("var(--material-pill-edge)");

    const shadow = declaration(shared, "--material-pill-shadow");
    expect(shadow).toContain("calc(1px * var(--surface-thickness))");
    expect(shadow).toContain("calc(4px * var(--surface-thickness))");
    expect(shadow).toContain("calc(-3px * var(--surface-thickness))");
    expect(shadow).toContain("var(--material-contact) 12%");
    expect(declaration(shared, "--glass-pill-shadow")).toBe("var(--material-pill-shadow)");

    expect(declaration(semanticShared, "--slider-thumb-fill")).toBe("var(--surface-elevated)");
  });

  test("leaves radii, elevation and desktop geometry where they were", () => {
    for (const [name, value] of [
      ["--radius-chip", "calc(0.375rem * var(--radius-k))"],
      ["--radius-control", "calc(var(--control-radius) * var(--radius-k))"],
      ["--radius-panel", "calc(1rem * var(--radius-k))"],
      ["--radius-overlay", "calc(1.25rem * var(--radius-k))"],
    ] as const) {
      expect(declaration(source.scale, name)).toBe(value);
    }
    expect(source.paint).not.toContain("border-radius");

    expect(declaration(light, "--elev-1")).toBe("0 1px 2px oklch(0.3 0.004 88.6 / 0.05)");
    expect(declaration(light, "--elev-2")).toBe("0 8px 24px -14px oklch(0.3 0.004 88.6 / 0.08)");
    expect(declaration(dark, "--elev-1")).toBe("0 1px 2px oklch(0.06 0.003 88.6 / 0.24)");
    expect(declaration(dark, "--elev-2")).toBe("0 8px 24px -16px oklch(0.06 0.003 88.6 / 0.22)");

    expect(roleRule("overlay")).toContain("--material-blur-k: 1.5");
    expect(declaration(shared, "--glass-overlay-backdrop")).toBe("var(--material-thick-backdrop)");
    expect(roleRule("pane")).toContain("--surface-light: var(--l-panel-light)");

    expect(component("features/trade/components/trade-dropdown.tsx")).toContain(
      'surfaceRole="overlay"',
    );
    expect(component("features/settings/components/settings-section.tsx")).toContain(
      'surfaceRole="card"',
    );
    expect(component("features/trade/components/orderbook-widget.tsx")).toContain(
      'surfaceRole="card"',
    );
  });
});
