/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import {
  GLASS_SURFACE_ROLES,
  resolveSurfaceRole,
  SURFACE_ROLES,
  type Material,
} from "../../components/surface/role";
import * as appearanceModule from "../../lib/appearance";

const MATERIALS: readonly Material[] = ["thin", "regular", "thick", "chrome", "opaque"];
const FACETS = ["fill", "backdrop", "edge", "sheen", "shadow", "fallback"] as const;

function read(name: string): string {
  return readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
}

const source = {
  paint: read("material.css"),
  material: read("tokens.material.css"),
  semantic: read("tokens.semantic.css"),
  utilities: read("utilities.css"),
  scale: read("tokens.scale.css"),
  preferences: read("preferences.css"),
  a11y: read("a11y.css"),
} as const;

const all = Object.values(source).join("\n");

const tableSource = readFileSync(new URL("../../components/ui/table.tsx", import.meta.url), "utf8");
const checkboxSource = readFileSync(
  new URL("../../components/ui/checkbox.tsx", import.meta.url),
  "utf8",
);
const tabsSource = readFileSync(new URL("../../components/ui/tabs.tsx", import.meta.url), "utf8");
const buttonSource = readFileSync(
  new URL("../../components/ui/button.tsx", import.meta.url),
  "utf8",
);
const inputSource = readFileSync(new URL("../../components/ui/input.tsx", import.meta.url), "utf8");
const nativeSelectSource = readFileSync(
  new URL("../../components/ui/native-select.tsx", import.meta.url),
  "utf8",
);
const segmentedSource = readFileSync(
  new URL("../../components/ui/segmented.tsx", import.meta.url),
  "utf8",
);
const sliderSource = readFileSync(
  new URL("../../components/ui/slider.tsx", import.meta.url),
  "utf8",
);
const dropdownSource = readFileSync(
  new URL("../../components/ui/dropdown-menu.tsx", import.meta.url),
  "utf8",
);
const tooltipSource = readFileSync(
  new URL("../../components/ui/tooltip.tsx", import.meta.url),
  "utf8",
);
const dialogSource = readFileSync(
  new URL("../../components/ui/dialog.tsx", import.meta.url),
  "utf8",
);
const orderFormFieldsSource = readFileSync(
  new URL("../../features/trade/components/order-form-fields.tsx", import.meta.url),
  "utf8",
);
const settingsSectionSource = readFileSync(
  new URL("../../features/settings/components/settings-section.tsx", import.meta.url),
  "utf8",
);

const DARK_AT = source.material.indexOf(':is([data-theme="dark"], .dark)');
const LIGHT_AT = source.material.indexOf(":root,\n  .light {");
const sharedMaterial = source.material.slice(0, LIGHT_AT);
const lightMaterial = source.material.slice(LIGHT_AT, DARK_AT);
const darkMaterial = source.material.slice(DARK_AT);

function declaration(block: string, name: string): string {
  const match = block.match(new RegExp(`${name}\\s*:\\s*([^;]+);`));
  return match?.[1]?.replaceAll(/\s+/g, " ").trim() ?? "";
}

function materialDefault(key: string): number {
  const value = (appearanceModule.DEFAULT_MATERIAL as unknown as Record<string, unknown>)[key];
  if (typeof value !== "number") throw new Error(`DEFAULT_MATERIAL.${key} missing`);
  return value;
}

describe("material core", () => {
  test("defines light defaults and dark overrides, never a light exclusion selector", () => {
    expect(all).not.toMatch(/:not\(\.dark\)/);
    expect(source.material).toContain(':is([data-theme="dark"], .dark)');
    expect(source.semantic).toContain(':is([data-theme="dark"], .dark)');
  });

  test("keeps paint in the components layer, out of class-star, id and important selectors", () => {
    expect(source.paint.startsWith("@layer components {")).toBe(true);
    expect(source.material.startsWith("@layer components {")).toBe(true);
    expect(checkboxSource).toContain('surfaceRole="control"');
    expect(checkboxSource).toContain('radius="chip"');
    expect(checkboxSource).toContain("data-active={checked || undefined}");
    expect(checkboxSource).not.toMatch(/bg-info|state-fill-rim|text-primary-foreground/);
    expect(checkboxSource).not.toContain("border-info");
    expect(tabsSource).toContain("data-active:border-b-brand data-active:bg-transparent");
    expect(buttonSource).toMatch(/outline:\s*"text-foreground"/);
    expect(segmentedSource).toContain("data-active={isSelected || undefined}");
    expect(segmentedSource).not.toContain("font-semibold");
    expect(segmentedSource).not.toContain("hover:text-foreground");
    expect(all).not.toContain("class*=");
    expect(all).not.toMatch(/#[A-Za-z_][\w-]*\s*(?:[,{])/);
    expect(all).not.toMatch(/(?:background|backdrop-filter|box-shadow|border)[^;{}]*!important/);
    for (const overlay of [dialogSource, dropdownSource, tooltipSource]) {
      expect(overlay).toContain("overlayHost");
      expect(overlay).toContain("overlayZ");
      expect(overlay).not.toMatch(/zIndex:\s*\d/);
    }
  });

  test("keeps material literals in the material tokens only", () => {
    const flat = [source.paint, source.utilities, source.semantic, source.a11y]
      .join("\n")
      .replaceAll(/@supports[^{]+/g, "");
    expect(flat).not.toMatch(/[^-](?:blur|saturate|brightness)\(/);
    expect(source.material).toMatch(/--material-backdrop:\s*blur\(/);
  });

  test("defines five materials with six facets from one shared recipe", () => {
    expect(MATERIALS).toHaveLength(5);
    for (const material of MATERIALS) {
      for (const facet of FACETS) {
        expect(source.material).toContain(`--material-${material}-${facet}:`);
      }
    }

    for (const material of ["thin", "regular", "thick", "chrome"]) {
      expect(lightMaterial).toContain(`--material-${material}-fill:`);
      expect(darkMaterial).toContain(`--material-${material}-fill:`);
    }

    for (const thickness of ["thin", "regular", "thick"]) {
      expect(lightMaterial).toContain(`--material-sheen-top-${thickness}:`);
      expect(darkMaterial).toContain(`--material-sheen-top-${thickness}:`);
    }

    expect(sharedMaterial).toContain("--material-opaque-fill:");
    expect(sharedMaterial).toContain("--material-opaque-sheen:");
  });

  test("keeps one owner for the shared material recipe", () => {
    for (const token of [
      "--light-azimuth:",
      "--light-ambient:",
      "--material-backdrop:",
      "--material-blur:",
      "--material-saturate:",
      "--material-tint-alpha:",
      "--material-specular:",
      "--material-refraction:",
      "--scrim-strength:",
      "--material-rim-band:",
      "--material-specular-reach:",
      "--material-thin-edge:",
      "--material-regular-edge:",
      "--material-thick-edge:",
      "--material-chrome-edge:",
      "--material-opaque-fill:",
      "--scroll-edge-fill:",
    ]) {
      expect(sharedMaterial.split(token)).toHaveLength(2);
      expect(lightMaterial).not.toContain(token);
      expect(darkMaterial).not.toContain(token);
    }

    expect(declaration(sharedMaterial, "--material-alpha")).toBe("0.32");
    expect(declaration(sharedMaterial, "--material-edge")).toBe("1");
    expect(declaration(sharedMaterial, "--material-sheen")).toBe("1");
    expect(declaration(sharedMaterial, "--material-blur")).toBe("18px");
    expect(declaration(sharedMaterial, "--material-saturate")).toBe("1.4");
    expect(declaration(sharedMaterial, "--material-tint-alpha")).toBe("0.12");
    expect(declaration(sharedMaterial, "--material-contact")).toContain(
      "var(--material-ambient-tint)",
    );
    expect(declaration(sharedMaterial, "--light-azimuth")).toBe("348deg");
    expect(declaration(sharedMaterial, "--light-span")).toBe("96");
    expect(declaration(sharedMaterial, "--light-lobe")).toBe("28");
    expect(declaration(sharedMaterial, "--light-ambient-tint")).toBe("0.04");
    expect(declaration(sharedMaterial, "--light-rim-width")).toBe("1px");
    expect(source.material).toMatch(
      /@media \(min-resolution: 2dppx\)[^}]*--light-rim-width:\s*0\.5px/,
    );
    expect(declaration(sharedMaterial, "--light-key-strength-0")).toBe("0.5");
    expect(declaration(sharedMaterial, "--light-key-strength-1")).toBe("0.75");
    expect(declaration(sharedMaterial, "--light-key-strength-2")).toBe("1");
    expect(declaration(sharedMaterial, "--light-thickness-0")).toBe("0.5");
    expect(declaration(sharedMaterial, "--light-thickness-1")).toBe("0.75");
    expect(declaration(sharedMaterial, "--light-thickness-2")).toBe("1");
    expect(declaration(sharedMaterial, "--material-rim-band")).toBe("var(--light-rim-width)");
    expect(declaration(sharedMaterial, "--material-specular-reach")).toContain("var(--light-lobe)");
    expect(declaration(sharedMaterial, "--material-occlusion")).toContain(
      "calc(-1 * var(--light-rim-width) * var(--surface-thickness))",
    );
    expect(declaration(sharedMaterial, "--material-occlusion")).toContain(
      "var(--material-rim-occlusion)",
    );

    for (const material of MATERIALS) {
      const edge = declaration(sharedMaterial, `--material-${material}-edge`);
      if (material === "chrome") {
        expect(edge).toBe(
          "inset 0 -0.5px 0 0 color-mix(in srgb, var(--material-rim-occlusion) 50%, transparent)",
        );
        continue;
      }
      expect(edge === "0 0 transparent" || edge === "var(--material-occlusion)").toBe(true);
      expect(edge).not.toContain("inset 0 0 0 1px");
      expect(edge).not.toContain("oklch(");
    }

    for (const material of ["thin", "regular", "thick"]) {
      const shadow = declaration(sharedMaterial, `--material-${material}-shadow`);
      expect(shadow).toContain("var(--material-rim-bloom)");
      expect(shadow).toContain("var(--material-contact)");
      expect(shadow).not.toContain("inset");
      expect(shadow).not.toMatch(/\d+px\s+\d+px\s+0/);
    }
    const chromeDrop = declaration(sharedMaterial, "--material-chrome-shadow");
    expect(chromeDrop.match(/var\(--material-contact\)/g) ?? []).toHaveLength(2);
    expect(chromeDrop).not.toContain("var(--material-rim-bloom)");
    expect(chromeDrop).not.toContain("inset");
    expect(chromeDrop).not.toMatch(/\d+px\s+\d+px\s+0/);
    expect(declaration(sharedMaterial, "--material-pill-shadow")).toContain(
      "var(--material-contact)",
    );
    expect(declaration(sharedMaterial, "--material-opaque-shadow")).toBe("0 0 transparent");

    for (const rim of [
      "--material-rim-top:",
      "--material-rim-bright:",
      "--material-rim-specular:",
      "--material-rim-shoulder:",
      "--material-rim-ambient:",
      "--material-rim-wall:",
      "--material-rim-body:",
      "--material-rim-occlusion:",
      "--material-rim-bounce:",
      "--material-rim-fill:",
      "--material-rim-well:",
      "--material-rim-bloom:",
      "--material-rim-contact:",
    ]) {
      expect(lightMaterial).toContain(rim);
      expect(darkMaterial).toContain(rim);
    }
    expect(all).not.toMatch(/--material-rim-(?:left|right|bottom|side|low|shade|glow|top-soft)/);
    expect(all.match(/348deg/g)).toHaveLength(1);
    expect(all).not.toMatch(/\b(?:168|360)deg\b/);
    expect(all.match(/--[a-z0-9-]*azimuth\s*:/g) ?? []).toEqual(["--light-azimuth:"]);
    expect(declaration(lightMaterial, "--material-ambient-tint")).not.toContain(
      "--wallpaper-image",
    );
    expect(source.paint).not.toContain("--light-azimuth");
    expect(source.paint).not.toMatch(/conic-gradient/);

    for (const level of ["0", "1", "2"] as const) {
      expect(source.paint).toContain(`[data-elevation="${level}"]`);
      expect(source.paint).toContain(`--surface-key-raw: var(--light-key-strength-${level})`);
      expect(source.paint).toContain(`--surface-thickness-raw: var(--light-thickness-${level})`);
    }
    expect(source.paint).toContain(
      "--surface-key-strength: calc(var(--surface-key-raw) * (1 + 0.12 * var(--hover, 0)))",
    );
    expect(source.paint).toMatch(
      /@media \(hover: hover\) and \(pointer: fine\)\s*{\s*\[data-role="control"\][^{]*{\s*--hover:\s*1/,
    );
    expect(source.paint).not.toMatch(/@media \(hover: hover\)\s*{/);
    expect(source.paint).not.toMatch(/hover[^{]*{[^}]*azimuth/);
    expect(source.paint).toMatch(
      /\[data-role="overlay"\]\[data-stack="material"\][\s\S]*?--surface-key-strength:\s*calc\(var\(--surface-key-raw\) \* 0\.5\)/,
    );
    expect(declaration(lightMaterial, "--ambient-color")).toContain("oklch(0.99 0 0");
    expect(declaration(darkMaterial, "--ambient-color")).toContain("oklch(0.42 0 0");
    for (const block of [lightMaterial, darkMaterial]) {
      expect(declaration(block, "--material-neutral-tint")).toMatch(
        /var\(--(?:p-)?(?:neutral|paper|night)-[a-z0-9-]+\)/,
      );
      expect(declaration(block, "--material-ambient-tint")).toMatch(/color-mix\(\s*in oklch/);
      expect(declaration(block, "--material-ambient-tint")).toMatch(
        /var\(--(?:p-)?(?:neutral|paper|night)-[a-z0-9-]+\)/,
      );
    }
    expect(all).not.toMatch(/--ambient-[123]\b/);
  });

  test("paints one directional reflection per layer, never a ring", () => {
    expect(declaration(sharedMaterial, "--material-specular-reach")).toContain("var(--light-lobe)");
    for (const name of ["--l-specular", "--l-wall", "--l-wall-deep", "--l-body"]) {
      expect(source.paint).toContain(`${name}:`);
    }
    expect(source.paint).toContain("--l-panel-light:");
    expect(source.paint).toContain("--l-overlay-light:");
    expect(source.paint).toContain("--l-control-light:");
    expect(source.paint).toContain("--l-well-light:");
    expect(source.paint).not.toContain("--material-specular:");
    for (const thickness of ["thin", "regular", "thick"]) {
      expect(declaration(sharedMaterial, `--material-${thickness}-sheen`)).toContain(
        "transparent 0",
      );
    }

    expect(declaration(sharedMaterial, "--material-panel-light").length).toBe(0);
    expect(declaration(sharedMaterial, "--material-control-light").length).toBe(0);

    for (const block of [lightMaterial, darkMaterial]) {
      const well = declaration(block, "--well-shadow");
      expect(well).toContain("inset 0 1px 0");
      expect(well).toContain("var(--material-rim-wall)");
      expect(well).toContain("inset 0 -1px 0");
      expect(well).not.toContain("0 0 0");
    }

    expect(declaration(sharedMaterial, "--material-chrome-edge")).toBe(
      "inset 0 -0.5px 0 0 color-mix(in srgb, var(--material-rim-occlusion) 50%, transparent)",
    );
    expect(declaration(sharedMaterial, "--material-occlusion")).not.toContain("0 0 0");
    expect(source.paint).not.toMatch(/conic-gradient/);
    expect(all).not.toMatch(/\b360deg\b/);
  });

  test("paints focus as an inner glass press, never an ink ring", () => {
    const block = (selector: string): string => {
      const start = source.utilities.indexOf(selector);
      expect(start).toBeGreaterThan(-1);
      return source.utilities.slice(start, source.utilities.indexOf("}", start));
    };

    const focus = block(":focus-visible,\n").replaceAll(/\s+/g, " ");
    expect(focus).toContain("inset 0 var(--light-rim-width) 0 0 var(--material-specular-top)");
    expect(focus).toContain(
      "--material-occlusion, inset 0 calc(-1 * var(--light-rim-width)) 0 0 var(--focus-occlusion)",
    );
    expect(focus).toContain(
      "0 0 var(--focus-glow) color-mix(in srgb, var(--focus-color) 28%, transparent)",
    );
    expect(focus).toContain("outline: none");
    expect(focus).not.toContain("scale:");
    expect(focus).not.toContain("inset 0 0 0");

    const active = block(":focus-visible:active,\n");
    expect(active).toContain("inset 0 var(--light-rim-width) 0 0 var(--focus-occlusion)");
    expect(active).toContain(
      "inset 0 calc(-1 * var(--light-rim-width)) 0 0 var(--material-specular-bottom)",
    );
    expect(active).toContain("color-mix(in srgb, var(--focus-color) 20%, transparent)");
    expect(active).toContain("--press: 1");
    expect(active).not.toContain("scale:");
    expect(active).not.toContain("inset 0 0 0");

    expect(block(".focus-delegated:focus-visible::after {")).toContain(
      "box-shadow: var(--focus-glass)",
    );
    expect(block('.invalid-ring[aria-invalid="true"],')).not.toContain("inset 0 0 0");

    expect(all).not.toContain("inset 0 0 0");
    const outlines = [...source.utilities.matchAll(/outline:\s*([^;]+);/g)].map((match) =>
      match[1]?.trim(),
    );
    expect(outlines.length).toBeGreaterThan(0);
    expect(outlines.every((value) => value === "none")).toBe(true);
    expect(source.utilities).not.toContain('a[href="#main-content"]');

    expect(source.a11y).toMatch(
      /@media \(prefers-contrast: more\)[\s\S]*?outline:\s*var\(--focus-width\) solid var\(--focus-color\)/,
    );
    expect(source.a11y).toMatch(
      /@media \(forced-colors: active\)[\s\S]*?outline:\s*var\(--focus-width\) solid Highlight/,
    );
  });

  test("emits and consumes the specular and refraction dials", () => {
    expect(declaration(sharedMaterial, "--material-specular")).toBe("1");
    expect(declaration(sharedMaterial, "--material-refraction")).toBe("0.18");
    expect(declaration(sharedMaterial, "--material-specular-reach")).toContain(
      "var(--material-specular)",
    );
    expect(source.paint).toContain("var(--material-specular)");
    expect(source.paint).toContain("var(--material-refraction)");
  });

  test("keeps the edge strength equal across both modes", () => {
    const alpha = (block: string, name: string): number => {
      const raw = declaration(block, name);
      const match = /calc\(([\d.]+) \* var\(--material-edge\)\)/.exec(raw);
      expect(match).not.toBeNull();
      return Number(match?.[1] ?? 0);
    };

    for (const name of [
      "--material-rim-top",
      "--material-rim-bright",
      "--material-rim-specular",
      "--material-rim-shoulder",
      "--material-rim-bounce",
      "--material-rim-occlusion",
    ]) {
      expect(alpha(darkMaterial, name)).toBe(alpha(lightMaterial, name));
    }
    expect(alpha(lightMaterial, "--material-rim-specular")).toBe(0.94);
    expect(alpha(darkMaterial, "--material-rim-shoulder")).toBeLessThan(
      alpha(darkMaterial, "--material-rim-specular"),
    );
    expect(declaration(darkMaterial, "--material-rim-specular")).toContain("oklch(1 0 0");
    for (const name of [
      "--material-rim-wall",
      "--material-rim-body",
      "--material-rim-occlusion",
      "--material-rim-contact",
      "--material-rim-fill",
      "--material-rim-well",
      "--material-rim-bloom",
    ]) {
      for (const block of [lightMaterial, darkMaterial]) {
        expect(declaration(block, name).length).toBeGreaterThan(0);
        expect(declaration(block, name)).not.toMatch(/\b(?:265|275)\b/);
      }
    }
  });

  test("keeps one owner for mode-invariant semantic aliases", () => {
    const LIGHT_AT_SEMANTIC = source.semantic.indexOf(":root,\n.light {");
    const DARK_AT_SEMANTIC = source.semantic.indexOf(':is([data-theme="dark"], .dark)');
    const shared = source.semantic.slice(0, LIGHT_AT_SEMANTIC);
    const light = source.semantic.slice(LIGHT_AT_SEMANTIC, DARK_AT_SEMANTIC);
    const dark = source.semantic.slice(DARK_AT_SEMANTIC);
    const names = (block: string): string[] =>
      [...block.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((match) => match[1]!);

    for (const name of [
      "--background",
      "--foreground",
      "--card",
      "--muted",
      "--input",
      "--control-border",
      "--focus-color",
      "--focus-width",
      "--focus-offset",
      "--focus-glow",
      "--selected-ink",
      "--selected-shadow",
      "--control-active-bg",
      "--control-hover-bg",
      "--state-hover-tint",
      "--state-hover-fill",
      "--state-selected-fill",
      "--state-selected-ink",
      "--state-disabled-opacity",
      "--state-fill-rim",
      "--option-card-active-bg",
      "--brand",
      "--brand-foreground",
      "--danger-border",
      "--danger-text",
      "--market-up-foreground",
      "--info",
    ]) {
      expect(names(shared).filter((token) => token === name)).toHaveLength(1);
    }

    const modeOverrides = ["--primary-foreground"];
    expect(
      names(dark)
        .filter((name) => modeOverrides.includes(name))
        .sort(),
    ).toEqual([...modeOverrides].sort());
    expect(
      names(dark)
        .filter((name) => !modeOverrides.includes(name))
        .sort(),
    ).toEqual(
      names(light)
        .filter((name) => !modeOverrides.includes(name))
        .sort(),
    );
    expect(names(light)).not.toContain("--info");

    const baseDecl = (block: string): string => declaration(block, "--surface-base");
    expect(baseDecl(light)).toBe("var(--p-paper-raised)");
    expect(baseDecl(dark)).toBe("var(--p-night-raised)");
    expect(declaration(light, "--accent-ink")).toBe("var(--p-accent)");
    expect(declaration(dark, "--accent-ink")).toBe("var(--p-accent-ink-dark)");
    expect(declaration(light, "--brand-fill")).toBe("var(--p-accent)");
    expect(declaration(dark, "--brand-fill")).toBe("var(--p-brand-fill-dark)");
    expect(declaration(light, "--border-subtle")).toBe("var(--p-line)");
    expect(declaration(dark, "--border-subtle")).toBe("var(--p-line-dark)");
    expect(declaration(shared, "--border")).toBe("var(--border-subtle)");
    expect(declaration(shared, "--control-border")).toBe("transparent");
    expect(declaration(shared, "--selected-shadow")).toContain("var(--material-rim-top)");
    expect(declaration(shared, "--selected-shadow")).not.toContain("inset 0 0 0 1px");
    expect(declaration(shared, "--input")).toBe("var(--well-fill)");
  });

  test("maps every role to a legal material or to no material at all", () => {
    expect(SURFACE_ROLES).toHaveLength(6);
    for (const role of SURFACE_ROLES) {
      const recipe = resolveSurfaceRole(role);
      expect(recipe.role).toBe(role);
      if (recipe.glass) {
        expect(MATERIALS).toContain(recipe.material);
      } else {
        expect(recipe).not.toHaveProperty("material");
      }
    }

    for (const role of GLASS_SURFACE_ROLES) {
      const recipe = resolveSurfaceRole(role);
      expect(recipe.glass).toBe(true);
      expect(recipe.material).toBeDefined();
    }
  });

  test("dresses every field in the shared material edge, never an ink ring", () => {
    const role = (component: string): string | undefined =>
      /surfaceAttrs\(\{\s*role:\s*"([a-z]+)"/.exec(component)?.[1];
    expect(role(inputSource)).toBe("well");
    expect(role(nativeSelectSource)).toBe("well");

    const fieldRule =
      source.paint.match(
        /\[data-role="well"\]:is\(\[data-slot="input"\], \[data-slot="native-select"\]\)\s*\{[^}]*}/,
      )?.[0] ?? "";
    expect(fieldRule).toContain("var(--content-occlusion)");
    expect(fieldRule).toContain("inset 0 var(--light-rim-width) 0 0 var(--material-specular-top)");
    expect(fieldRule).toContain(
      "inset 0 calc(-1 * var(--light-rim-width)) 0 0 var(--material-specular-bottom)",
    );
    expect(fieldRule).toContain("calc(var(--material-rim-band) * 4) var(--material-rim-fill)");
    expect(fieldRule).toContain("var(--well-shadow)");
    expect(fieldRule).not.toMatch(/inset 0 0 0/);
    expect(fieldRule).not.toContain("var(--text-primary)");
    expect(fieldRule).not.toMatch(/backdrop/);

    const insetEdge = declaration(sharedMaterial, "--material-inset-edge");
    expect(insetEdge).toContain("inset 0 var(--light-rim-width) 0 0 var(--material-specular-top)");
    expect(insetEdge).toContain(
      "inset 0 calc(-1 * var(--light-rim-width)) 0 0 var(--material-specular-bottom)",
    );
    expect(declaration(sharedMaterial, "--material-inner-glow")).toContain(
      "calc(var(--material-rim-band) * 4) var(--material-rim-fill)",
    );
    expect(source.material).not.toContain("--field-edge");
    expect(source.paint).not.toContain("--field-edge");

    for (const field of [inputSource, nativeSelectSource]) {
      expect(field).not.toContain("--field-edge");
      expect(field).not.toContain("box-shadow");
    }
  });

  test("keeps the backdrop for glass and separates content by light", () => {
    expect(resolveSurfaceRole("control").glass).toBe(false);
    expect(resolveSurfaceRole("control").blur).toBe(false);
    expect(declaration(sharedMaterial, "--material-thin-backdrop")).toBe(
      "blur(calc(var(--material-blur) * var(--material-blur-k, 1) * 0.7)) saturate(calc(var(--material-saturate) * 1.04))",
    );
    expect(declaration(source.material, "--material-backdrop")).toContain("blur(");

    const controlRule = source.paint.match(/\[data-role="control"\]\s*{[^}]*}/)?.[0] ?? "";
    expect(controlRule).not.toContain("--surface-backdrop");
    expect(controlRule).toContain("--surface-light: var(--l-control-light)");
    expect(controlRule).not.toContain("--material-blur-k");

    // Only glass carries a material, and only glass carries a backdrop.
    const glassRule = source.paint.match(/\[data-material\]\s*\{[^}]*}/)?.[0] ?? "";
    expect(glassRule).toContain("backdrop-filter: var(--surface-backdrop)");
    for (const role of ["overlay", "chrome", "pill"] as const) {
      expect(resolveSurfaceRole(role).blur).toBe(true);
      expect(resolveSurfaceRole(role).material).toBeDefined();
    }
    expect(source.paint).not.toMatch(
      /:is\(\[data-role="pane"\], \[data-role="card"\], \[data-role="control"\]\)\s*{[^}]*backdrop/,
    );
    expect(source.paint).not.toMatch(/\[data-role="overlay"\] \[data-role="control"\]/);
  });

  test("selects through the material light, not a drawn border", () => {
    expect(source.paint).toMatch(/--l-sel-gain:\s*calc\(1 \+ 0\.75 \* var\(--sel, 0\)\)/);
    expect(source.paint).toMatch(/--l-rim:[\s\S]*?var\(--l-sel-gain\)/);
    expect(source.paint).toMatch(/--l-tint-strength:[\s\S]*?var\(--sel, 0\) \* 14%/);
    expect(source.paint).not.toMatch(/border(?:-width|-style)?: [^;]*--focus-color/);
  });

  test("keeps the glass colours off channel literals", () => {
    expect(source.material).not.toMatch(/rgba?\(/);
    expect(all).not.toMatch(/rgba?\(/);
  });

  test("blurs overlays once per region", () => {
    expect(resolveSurfaceRole("overlay").blur).toBe(true);
    expect(declaration(sharedMaterial, "--material-thick-backdrop")).toBe(
      "var(--material-backdrop)",
    );
    expect(declaration(source.material, "--material-backdrop")).toContain(
      "blur(calc(var(--material-blur)",
    );
    expect(declaration(sharedMaterial, "--material-blur")).toBe("18px");
    expect(source.paint).toMatch(/\[data-role="overlay"\] \[data-role="overlay"\]/);
  });

  test("flattens a pill or chrome nested in an overlay to content paint", () => {
    const flatten =
      source.paint.match(
        /\[data-role="overlay"\] :is\(\[data-role="pill"\], \[data-role="chrome"\]\)\s*\{[^}]*}/,
      )?.[0] ?? "";
    expect(flatten).not.toBe("");

    // Content under glass: one tonal fill and its light, never a second backdrop or border.
    expect(flatten).toContain("--surface-fill: var(--content-fill)");
    expect(flatten).toContain("--surface-backdrop: none");
    expect(flatten).toContain("background-color: var(--surface-fill)");
    expect(flatten).toContain("background-image: var(--surface-light)");
    expect(flatten).toContain("box-shadow: var(--l-edge), var(--content-occlusion), var(--l-drop)");
    expect(flatten).toContain("-webkit-backdrop-filter: none");
    expect(flatten).toContain("backdrop-filter: none");
    expect(flatten).toContain("border: 0");
    expect(flatten).not.toContain("var(--surface-backdrop)");
    expect(flatten).not.toMatch(/--material-(?:tint-layer|inset-edge|inner-glow)/);
    expect(flatten.slice(0, flatten.indexOf("{"))).not.toContain("data-material");

    const innerFill =
      source.paint.match(/\[data-role="overlay"\] \[data-role="pill"\]\s*\{[^}]*}/)?.[0] ?? "";
    expect(innerFill).not.toContain("--slider-thumb-fill");

    // The overlay shell stays glass, and a pill outside an overlay keeps its own backdrop.
    expect(source.paint).toMatch(
      /\[data-role="overlay"\]\s*\{[^}]*--surface-backdrop:\s*var\(--glass-overlay-backdrop\)/,
    );
    expect(source.paint).toMatch(
      /\[data-role="pill"\]\s*\{[^}]*--surface-backdrop:\s*var\(--glass-pill-backdrop\)[^}]*--material-blur-k:\s*1\b/,
    );
    expect(source.paint).toMatch(
      /\[data-role="chrome"\]\s*\{[^}]*--surface-backdrop:\s*var\(--glass-chrome-backdrop\)/,
    );
  });

  test("fills a downgraded pill and chrome from the glass, the overlay from paper", () => {
    const tail = source.paint.slice(
      source.paint.indexOf(':is([data-role="chrome"], [data-role="pill"]) {'),
    );
    const downgrade =
      tail.match(
        /:is\(\[data-role="chrome"\], \[data-role="pill"\], \[data-role="overlay"\]\):not\(\[data-material\]\)\s*\{[^}]*}/,
      )?.[0] ?? "";
    expect(downgrade).toContain("--surface-light: var(--l-panel-light)");
    expect(downgrade).not.toContain("var(--surface-elevated)");
    expect(downgrade).not.toContain("--surface-fill");

    expect(tail).toMatch(
      /\[data-role="chrome"\]:not\(\[data-material\]\)\s*{\s*--surface-fill:\s*var\(--glass-chrome-fill\)/,
    );
    expect(tail).toMatch(
      /\[data-role="pill"\]:not\(\[data-material\]\)\s*{\s*--surface-fill:\s*var\(--glass-pill-fill\)/,
    );
    expect(tail).toMatch(
      /\[data-role="overlay"\]:not\(\[data-material\]\)\s*{\s*--surface-fill:\s*var\(--surface-elevated\)/,
    );

    // Downgraded glass still paints as content: no backdrop, one rim, one occlusion.
    expect(source.paint).toMatch(
      /:is\(\[data-role="chrome"\], \[data-role="pill"\], \[data-role="overlay"\]\):not\(\[data-material\]\)\s*{[^}]*backdrop-filter:\s*none/,
    );
  });

  test("points the mobile menu at the solid overlay and the shared scrim", () => {
    expect(declaration(source.scale, "--menu-scrim")).toBe("var(--scrim)");
    expect(source.scale.match(/--menu-scrim:/g)).toHaveLength(1);
    expect(declaration(source.semantic, "--sheet-fill")).toBe("var(--surface-elevated)");
    expect(declaration(sharedMaterial, "--glass-overlay-fallback")).toBe(
      "var(--material-thick-fallback)",
    );
    expect(declaration(sharedMaterial, "--material-thick-fallback")).toBe("var(--surface-base)");

    const sheet = readFileSync(
      new URL("../../layouts/mobile/mobile-menu-sheet.tsx", import.meta.url),
      "utf8",
    );
    expect(sheet).toContain('data-role="overlay"');
    expect(sheet).toContain('data-light="true"');
    expect(sheet).not.toContain('data-material="thick"');
    expect(sheet).not.toContain('data-role="pane"');
    expect(sheet).not.toContain('"regular"');
  });

  test("tints the travelling pill and keeps the mobile bar tint-only", () => {
    const rule = source.utilities.match(/\.nav-active-pill\s*{[^}]*}/)?.[0] ?? "";
    expect(rule).toContain("background-color: var(--nav-slot-selected-fill)");
    expect(rule).toContain("box-shadow: var(--selected-shadow)");
    expect(rule).not.toContain("background-color: var(--selected-fill)");

    const nav = readFileSync(
      new URL("../../layouts/mobile/mobile-bottom-nav.tsx", import.meta.url),
      "utf8",
    );
    expect(nav).not.toContain("bg-(--nav-slot-selected-fill)");
    expect(nav).not.toContain("bg-(--selected-fill)");

    const slots = readFileSync(
      new URL("../../layouts/mobile/mobile-bottom-nav.tsx", import.meta.url),
      "utf8",
    );
    expect(slots).toContain("aria-[current=page]:text-(--selected-ink)");
    expect(slots).not.toContain("bg-(--nav-slot-selected-fill)");
    expect(slots).not.toContain("--selected-shadow");

    // Forced colours drop the mix, so the slot takes the system colour the selection already has.
    expect(source.a11y).toContain("--nav-slot-selected-fill: Highlight;");
  });

  test("gives the dark shell its own pane and keeps one family across a downgrade", () => {
    const refAt = source.material.indexOf('\n  [data-shell="mobile"] {');
    const refDarkAt = source.material.indexOf(
      '\n  :is([data-theme="dark"], .dark) [data-shell="mobile"] {',
    );
    expect(refAt).toBeGreaterThan(-1);
    expect(refDarkAt).toBeGreaterThan(refAt);

    const lightRef = source.material.slice(refAt, refDarkAt);
    const darkRef = source.material.slice(refDarkAt);

    for (const [label, ref] of [
      ["light", lightRef],
      ["dark", darkRef],
    ] as const) {
      const base = declaration(ref, "--glass-ref-base");
      expect({ label, literal: /\b\d{1,3} \d{1,3} \d{1,3}\b/.test(base) }).toEqual({
        label,
        literal: false,
      });
      expect({
        label,
        base: base === "" || /var\(--(?:p-)?(?:neutral|paper|night)-/.test(base),
      }).toEqual({
        label,
        base: true,
      });
      expect(declaration(ref, "--glass-ref-highlight")).not.toContain("rgb(");
    }
    expect(declaration(darkRef, "--glass-ref-alpha")).toContain("var(--material-alpha)");
    expect(declaration(lightRef, "--glass-ref-backdrop")).toBe(
      "blur(calc(var(--material-blur) * var(--material-blur-k, 1) * 4 / 3)) saturate(var(--material-saturate))",
    );
    expect(source.material.match(/--glass-ref-backdrop\s*:/g)).toHaveLength(1);
    expect(source.material).toMatch(
      /\[data-shell="mobile"\]\s+:is\(\[data-role="pill"\], \[data-role="chrome"\], \[data-role="overlay"\]\)\[data-material\]\s*\{\s*--glass-ref-backdrop:/,
    );
    expect(all).not.toMatch(/saturate\(\s*\d/);

    // The capsule, the pills and the overlay carry one recipe, and a downgrade cannot leave it.
    for (const role of ["pill", "chrome", "overlay"] as const) {
      expect(source.paint).toContain(`[data-shell="mobile"] [data-role="${role}"][data-material]`);
      expect(source.paint).toContain(`--surface-fill: var(--glass-ref-${role}-fill)`);
    }
    expect(source.paint).toMatch(
      /\[data-shell="mobile"\] \[data-role="pill"\]:not\(\[data-material\]\)\s*{\s*--surface-fill:\s*var\(--glass-ref-pill-fill\)/,
    );
    expect(source.paint).toMatch(
      /\[data-shell="mobile"\] \[data-role="chrome"\]:not\(\[data-material\]\)\s*{\s*--surface-fill:\s*var\(--glass-ref-chrome-fill\)/,
    );
    expect(source.paint.match(/--surface-backdrop: var\(--glass-ref-backdrop\)/g)).toHaveLength(3);

    // The selected slot is a step of the pane under full-strength ink, not a fill of its own.
    expect(declaration(darkRef, "--nav-slot-selected-fill")).toContain(
      "var(--glass-ref-slot-base)",
    );

    expect(declaration(darkRef, "--nav-slot-selected-fill")).not.toContain("var(--selected-fill)");
    expect(declaration(darkRef, "--nav-slot-selected-fill")).not.toContain("var(--selected-ink)");
    expect(declaration(darkRef, "--muted-foreground")).toContain("var(--p-graphite-300)");
  });

  test("keeps the pane and the card off the backdrop", () => {
    expect(resolveSurfaceRole("pane").glass).toBe(false);
    expect(resolveSurfaceRole("pane").blur).toBe(false);
    expect(declaration(sharedMaterial, "--material-thin-backdrop")).toBe(
      "blur(calc(var(--material-blur) * var(--material-blur-k, 1) * 0.7)) saturate(calc(var(--material-saturate) * 1.04))",
    );
    expect(source.paint).toMatch(
      /\[data-material="thin"\]\s*{[^}]*--surface-backdrop:\s*var\(--material-thin-backdrop\)/,
    );
    expect(source.paint).toMatch(/\[data-role="pill"\]\s*{[^}]*--material-blur-k:\s*1\b/);
    expect(source.paint).toMatch(
      /\[data-role="pane"\]\s*{[^}]*--surface-light:\s*var\(--l-panel-light\)/,
    );
    expect(declaration(source.material, "--material-backdrop")).toContain(
      "var(--material-blur-k, 1)",
    );
  });

  test("flattens plain surfaces without erasing checked or selected state", () => {
    const flatten = all.match(
      /@media \(forced-colors: active\), \(prefers-contrast: more\), \(prefers-reduced-transparency: reduce\)/g,
    );
    expect(flatten).toHaveLength(1);
    expect(all.match(/prefers-reduced-transparency/g)).toHaveLength(1);

    expect(source.a11y).toMatch(/@layer components\s*\{\s*(?:\/\*[\s\S]*?\*\/\s*)?:is\(/);
    expect(source.a11y).toMatch(
      /\[data-material\]:not\(\s*\[data-role="page"\],[\s\S]*?border: 1px solid var\(--border-strong\)/,
    );
    expect(checkboxSource).toContain('data-state={checked ? "checked" : "unchecked"}');
    expect(source.paint).toMatch(
      /\[data-role="control"\]:not\(\[data-semantic-fill\]\):is\([\s\S]*?--sel:\s*1/,
    );
    expect(source.paint).toMatch(/--l-control-light:\s*var\(--l-tint\),\s*var\(--l-touch\),/);
    expect(source.paint).toMatch(
      /\[data-role="well"\]\s*>\s*\[data-role="control"\]:not\([\s\S]*?box-shadow: none/,
    );
    expect(source.paint).not.toContain("box-shadow: var(--selected-shadow)");
  });

  test("owns one scrim and one selected ramp", () => {
    expect(all.match(/background-color:\s*var\(--scrim\)/g)).toHaveLength(1);
    expect(all.match(/--scrim:/g)).toHaveLength(2);
    expect(declaration(sharedMaterial, "--scrim-strength")).toBe("1");
    expect(source.semantic.match(/--selected-fill:/g)).toHaveLength(1);
    expect(source.semantic).toContain("--option-card-active-bg: var(--selected-fill)");
    expect(source.semantic).toContain("--control-active-bg: var(--selected-fill)");
    expect(source.semantic).toContain("--state-selected-fill: var(--selected-fill)");
    expect(source.semantic).toContain("--control-hover-bg: var(--state-hover-tint)");
  });

  test("owns one fallback for browsers without backdrop filters", () => {
    expect(all.match(/@supports not \(\(backdrop-filter/g)).toHaveLength(1);
    expect(source.paint).toContain("--surface-fallback");
  });

  test("drops every superseded knob and keeps per-mode scrim constants", () => {
    expect(source.preferences).not.toMatch(/--material-[a-z-]+:/);
    expect(source.material).not.toMatch(/--(?:scrim-k|ambient-k|noise-a)\b/);
    for (const block of [lightMaterial, darkMaterial]) {
      expect(declaration(block, "--scrim")).toContain("var(--scrim-strength)");
      expect(declaration(block, "--scrim")).toMatch(
        /var\(--(?:p-)?(?:neutral|paper|night)-[a-z0-9-]+\)/,
      );
      expect(declaration(block, "--scrim")).not.toMatch(/\b(?:265|275)\b/);
    }
  });

  test("keeps the dark identity at material defaults", () => {
    expect(declaration(sharedMaterial, "--material-alpha")).toBe("0.32");
    expect(declaration(sharedMaterial, "--material-edge")).toBe("1");
    expect(declaration(sharedMaterial, "--material-sheen")).toBe("1");

    expect(declaration(darkMaterial, "--material-thin-fill")).toContain(
      "calc(34% * var(--material-alpha))",
    );
    expect(declaration(darkMaterial, "--material-regular-fill")).toContain(
      "calc(56% * var(--material-alpha))",
    );
    expect(declaration(darkMaterial, "--material-thick-fill")).toContain(
      "calc(84% * var(--material-alpha))",
    );
    expect(declaration(darkMaterial, "--material-chrome-fill")).toContain(
      "calc(60% * var(--material-alpha))",
    );
    expect(declaration(sharedMaterial, "--material-opaque-fill")).toBe("var(--surface-base)");
    expect(declaration(sharedMaterial, "--material-thin-backdrop")).toBe(
      "blur(calc(var(--material-blur) * var(--material-blur-k, 1) * 0.7)) saturate(calc(var(--material-saturate) * 1.04))",
    );
    expect(declaration(sharedMaterial, "--material-regular-backdrop")).toBe(
      "blur(calc(var(--material-blur) * var(--material-blur-k, 1) * 0.9)) saturate(calc(var(--material-saturate) * 1.01))",
    );
    expect(declaration(source.material, "--material-backdrop")).toContain("blur(");
    expect(declaration(darkMaterial, "--well-fill")).toMatch(
      /color-mix\(in oklch, var\(--(?:p-)?(?:neutral|paper|night)-/,
    );
    expect(declaration(lightMaterial, "--material-rim-specular")).toContain(
      "calc(0.94 * var(--material-edge))",
    );
    expect(declaration(darkMaterial, "--material-rim-bounce")).toContain(
      "calc(0.42 * var(--material-edge))",
    );
    for (const name of ["--material-rim-fill", "--material-rim-bloom"]) {
      for (const block of [lightMaterial, darkMaterial]) {
        expect(declaration(block, name)).not.toMatch(/\b(?:265|275)\b/);
        expect(declaration(block, name)).toMatch(
          /var\(--(?:p-)?(?:neutral|paper|night)-[a-z0-9-]+\)/,
        );
      }
    }
    expect(declaration(lightMaterial, "--well-shadow")).toContain("var(--material-rim-well)");
    expect(declaration(darkMaterial, "--well-shadow")).toContain("var(--material-rim-well)");
  });

  test("keeps the slider thumb solid on the control surface", () => {
    expect(sliderSource).toContain('surfaceAttrs({ role: "control" })');
    expect(sliderSource).not.toContain('role: "pill"');
    expect(sliderSource).not.toMatch(/data-material|data-glass/);
    expect(declaration(source.semantic, "--slider-thumb-fill")).toBe("var(--surface-elevated)");
  });

  test("keeps the CSS fallback neutral and the default preset liquid", () => {
    expect(appearanceModule.DEFAULT_APPEARANCE.materialPreset).toBe("liquid");
    expect(materialDefault("materialBlur")).toBe(18);
    expect(materialDefault("materialAlpha")).toBe(0.32);
    expect(declaration(sharedMaterial, "--material-blur")).toBe("18px");
    expect(declaration(sharedMaterial, "--material-alpha")).toBe("0.32");
  });

  test("keeps the scroll edge visible", () => {
    expect(declaration(sharedMaterial, "--scroll-edge-fill")).toContain("linear-gradient");
    expect(source.scale).toContain("--scroll-edge-h: 2.5rem");
    expect(source.utilities).toMatch(
      /\.scroll-edge::before\s*{[^}]*height:\s*var\(--scroll-edge-h\)/,
    );
  });

  test("renders the table head transparent and sticky, not a well", () => {
    expect(source.paint).not.toContain(".table-head");
    expect(source.paint).toMatch(
      /\[data-role="well"\]\s*{[^}]*--surface-backdrop:\s*none[^}]*box-shadow:\s*var\(--well-shadow\)/,
    );
    expect(resolveSurfaceRole("well").blur).toBe(false);
    expect(tableSource).not.toContain("surfaceAttrs");
    expect(tableSource).not.toMatch(/<thead[^>]*data-(?:role|material)/);
    expect(tableSource).not.toMatch(/<thead[^>]*bg-/);
    expect(tableSource).toContain('className={cn("table-head", className)}');
    expect(tableSource).not.toMatch(/<th(?:\s|>)[^>]*(?:surfaceAttrs|data-material)/);

    const headUtility = source.utilities.match(/\.table-head\s*{[^}]*}/)?.[0] ?? "";
    expect(headUtility).not.toMatch(/background|backdrop|box-shadow/);
    expect(headUtility).toContain("position: sticky");
    expect(headUtility).toContain("z-index: var(--z-table-head)");
    expect(tableSource).toContain("z-(--z-table-row)");
    expect(tableSource).not.toMatch(/z-index|z-\[/);
  });

  test("drops the superseded material variables", () => {
    expect(source.a11y).not.toMatch(/\[data-shell-content\]\s*>\s*header/);

    expect(source.utilities).not.toContain("overlay-panel");
    expect(source.utilities).not.toContain("trade-market-dropdown-content");
    expect(orderFormFieldsSource).not.toContain("--semantic-fill-rim");
    expect(orderFormFieldsSource).not.toContain("var(--material-rim-top)");
    expect(lightMaterial).toContain("--material-rim-top:");
    expect(darkMaterial).toContain("--material-rim-top:");

    const controlRule = source.paint.match(/\[data-role="control"\]\s*{[^}]*}/)?.[0] ?? "";
    expect(controlRule).not.toContain("--surface-backdrop");
    expect(controlRule).toContain("--surface-light: var(--l-control-light)");
    expect(controlRule).not.toContain("border");
    expect(controlRule).not.toContain("material-chrome-edge");
    expect(source.paint).not.toMatch(/border(?:-width|-style)?:\s*[^;]*1px/);

    for (const well of [
      declaration(lightMaterial, "--well-shadow"),
      declaration(darkMaterial, "--well-shadow"),
    ]) {
      expect(well).toContain("inset");
      expect(well).not.toContain("0 0 0 1px");
      expect(well).not.toContain("--border");
    }

    for (const material of ["thin", "regular", "thick"]) {
      const shadow = declaration(sharedMaterial, `--material-${material}-shadow`);
      expect(shadow).toContain("var(--material-rim-bloom)");
      expect(shadow).not.toContain("inset");
    }
    expect(declaration(sharedMaterial, "--material-chrome-shadow")).not.toContain(
      "var(--material-rim-bloom)",
    );
    expect(declaration(sharedMaterial, "--material-opaque-shadow")).toBe("0 0 transparent");
    expect(source.paint).not.toContain("--elev-2");
    expect(source.utilities).not.toMatch(
      /--normal-(?:border|shadow):[^;]*(?:material-rim-line|elev)/,
    );
    expect(declaration(sharedMaterial, "--material-opaque-edge")).toBe("0 0 transparent");

    const toast = source.utilities.match(/\[data-sonner-toast\]\s*{[^}]*}/)?.[0] ?? "";
    expect(toast).toContain("border-color: transparent");
    expect(toast).toContain("box-shadow: var(--material-thick-edge), var(--material-thick-shadow)");
    expect(source.paint).not.toMatch(/--surface-edge:\s*var\(--control-border\)/);
  });

  test("lets the empty toaster pass clicks through so the first nav tap lands", () => {
    const toaster = source.utilities.match(/\[data-sonner-toaster\]\s*{[^}]*}/)?.[0] ?? "";
    const toast = source.utilities.match(/\[data-sonner-toast\]\s*{[^}]*}/)?.[0] ?? "";
    expect(source.scale).toMatch(/\.overlay-host\s*>\s*\*\s*{[^}]*pointer-events:\s*auto/);
    expect(toaster).toContain("pointer-events: none");
    expect(toast).toContain("pointer-events: auto");
    expect(source.utilities).toMatch(
      /\[data-sonner-toast\]\s+\[data-close-button\]\s*{[^}]*pointer-events:\s*auto/,
    );
  });

  test("lifts the mobile toaster clear of the floating nav so a toast never covers the trigger", () => {
    expect(source.scale).toContain(
      "--nav-bottom: calc(env(safe-area-inset-bottom) + var(--float-inset))",
    );
    expect(source.scale).toContain("--nav-top: calc(var(--nav-bottom) + var(--nav-h))");
    const lift = source.utilities.match(
      /@media \(max-width: 63\.999rem\)\s*{\s*\[data-sonner-toaster\]\s*{([^}]*)}/,
    )?.[1];
    expect(lift).toBeDefined();
    expect(lift).not.toMatch(/--(?:offset|mobile-offset)-(?:top|left|right):/);
  });

  test("owns the material dials once and builds one backdrop recipe", () => {
    for (const token of [
      "--material-blur:",
      "--material-saturate:",
      "--material-tint-alpha:",
      "--material-specular-top:",
      "--material-specular-bottom:",
      "--material-inner-glow:",
    ]) {
      expect(sharedMaterial).toContain(token);
    }
    expect(lightMaterial).not.toContain("--material-tint:");
    expect(darkMaterial).not.toContain("--material-tint:");

    expect(source.material.match(/--material-backdrop\s*:/g) ?? []).toHaveLength(1);
    expect(source.material).toContain("--material-backdrop:");
    expect(declaration(source.material, "--material-backdrop")).toContain("var(--material-blur)");
    expect(declaration(source.material, "--material-backdrop")).toContain(
      "var(--material-saturate)",
    );
    expect(declaration(source.material, "--material-backdrop")).toContain("var(--material-blur-k");
  });

  test("derives the tint from the mode surface instead of a literal triplet", () => {
    expect(all).not.toContain("--material-tint-rgb");
    const tint = declaration(sharedMaterial, "--material-tint");
    expect(tint).toContain("var(--surface-base)");
    expect(tint).not.toMatch(/(?:oklch|rgb|hsl)\(/);
    expect(lightMaterial).not.toContain("--material-tint");
    expect(darkMaterial).not.toContain("--material-tint");
  });

  test("scales the shared blur per glass role", () => {
    const roleRule = (role: string): string =>
      source.paint.match(new RegExp(`\\n  \\[data-role="${role}"\\] \\{[^}]*\\}`))?.[0] ?? "";

    for (const [role, key] of [
      ["overlay", "1.5"],
      ["chrome", "1.2"],
      ["pill", "1"],
    ] as const) {
      expect(roleRule(role)).toContain(`--material-blur-k: ${key}`);
    }

    for (const role of ["pane", "card", "control", "well"]) {
      expect(roleRule(role)).not.toContain("--material-blur-k");
    }
  });

  test("composes a multi-layer inset edge instead of a border", () => {
    const edge = declaration(sharedMaterial, "--material-inset-edge");
    expect(edge.match(/inset/g) ?? []).toHaveLength(2);
    expect(edge).toContain("var(--material-specular-top)");
    expect(edge).toContain("var(--material-specular-bottom)");
    expect(declaration(sharedMaterial, "--material-inner-glow")).toContain("inset");
    expect(source.paint).toContain("var(--material-inset-edge)");
    expect(source.paint).toContain("var(--material-inner-glow)");
    expect(source.paint).not.toMatch(/border(?:-width|-style)?:\s*[^;]*1px/);
  });

  test("flattens to a solid surface when transparency is reduced", () => {
    const reduced = source.a11y.slice(source.a11y.indexOf("prefers-reduced-transparency"));
    expect(reduced).toContain("--material-backdrop: none");
    expect(reduced).toContain("var(--surface-fallback");
    expect(reduced).toContain("backdrop-filter: none");
  });

  test("resolves the settings card edge from the shared card recipe", () => {
    const surface = settingsSectionSource.match(/<Surface[\s\S]*?\/>/)?.[0] ?? "";
    expect(surface).toContain('surfaceRole="card"');
    expect(settingsSectionSource).not.toContain("CARD_EDGE");
    expect(settingsSectionSource).not.toContain("data-material");
    expect(settingsSectionSource).not.toMatch(/--material-|inset 0 0 0 1px|style=/);
    expect(all).not.toContain("settings-section");

    expect(declaration(sharedMaterial, "--material-regular-edge")).toBe(
      "var(--material-occlusion)",
    );
    expect(declaration(sharedMaterial, "--material-occlusion")).toContain(
      "var(--material-rim-occlusion)",
    );
    expect(source.paint).toMatch(
      /\[data-material="regular"\]\s*{[^}]*--surface-edge:\s*var\(--material-regular-edge\)/,
    );

    const inset = declaration(sharedMaterial, "--material-inset-edge");
    expect(inset.match(/inset/g) ?? []).toHaveLength(2);
    expect(inset).toContain("inset 0 var(--light-rim-width) 0 0 var(--material-specular-top)");
  });

  test("puts the settings clip on the panel and the fade on the scroll position", () => {
    const slotClass = (slot: string): string =>
      settingsSectionSource.match(new RegExp(`data-slot="${slot}"\\s+className="([^"]+)"`))?.[1] ??
      "";

    const panel = slotClass("settings-panel");
    expect(panel).toContain("overflow-clip");
    expect(panel).toContain("rounded-panel");
    expect(panel).toContain("isolate");

    const scroll = slotClass("settings-scroll");
    expect(scroll).toContain("overflow-y-auto");
    expect(scroll).toContain("rounded-none");
    expect(scroll).toContain("p-(--settings-pane-pad)");
    expect(scroll).not.toContain("rounded-panel");
    expect(settingsSectionSource).not.toContain("ScrollEdge");

    expect(source.utilities).toMatch(
      /@property --scroll-edge-fade\s*{\s*syntax:\s*"<length>";\s*inherits:\s*false;\s*initial-value:\s*0px;/,
    );
    expect(source.utilities).toContain("scroll-padding-block: 24px");

    const keyframes =
      source.utilities.match(/@keyframes scroll-edge-enter\s*{[\s\S]*?\n  }/)?.[0] ?? "";
    expect(keyframes).toContain("--scroll-edge-fade: 0px");
    expect(keyframes).toContain("--scroll-edge-fade: 24px");
    expect(keyframes).not.toContain("opacity");

    const timelineAt = source.utilities.indexOf("@supports (animation-timeline: scroll())");
    expect(timelineAt).toBeGreaterThan(-1);
    expect(source.utilities.slice(0, timelineAt)).not.toContain("mask-image");

    const scrollDriven = source.utilities.slice(timelineAt);
    expect(scrollDriven).toContain("animation-timeline: scroll(self block)");
    expect(scrollDriven).toContain("mask-composite: intersect");
    expect(scrollDriven).toMatch(
      /mask-image:\s*linear-gradient\(to bottom, transparent 0px, #000 var\(--scroll-edge-fade, 0px\)\),\s*linear-gradient\(to top, transparent 0px, #000 var\(--scroll-edge-fade-bottom, 0px\)\)/,
    );

    const fallback = source.utilities.slice(
      source.utilities.indexOf("@supports not (animation-timeline: scroll())"),
    );
    expect(fallback).toContain(
      "mask-image: linear-gradient(to bottom, transparent 0px, #000 24px)",
    );
    expect(fallback).not.toContain("to top");
  });
});
