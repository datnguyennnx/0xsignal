/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { resolveSurfaceRole, SURFACE_ROLES, type Material } from "../../components/surface/role";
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
const toggleSource = readFileSync(
  new URL("../../components/ui/toggle.tsx", import.meta.url),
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
    expect(buttonSource).not.toContain("border-control-border");
    expect(buttonSource).toMatch(/outline:\s*"text-foreground"/);
    expect(inputSource).not.toContain("border-control-border");
    expect(nativeSelectSource).not.toContain("border-control-border");
    expect(toggleSource).not.toContain("border-control-border");
    expect(sliderSource).not.toContain("border-control-border");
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
      "--control-bg:",
      "--scroll-edge-fill:",
    ]) {
      expect(sharedMaterial.split(token)).toHaveLength(2);
      expect(lightMaterial).not.toContain(token);
      expect(darkMaterial).not.toContain(token);
    }

    expect(declaration(sharedMaterial, "--material-alpha")).toBe(
      String(materialDefault("materialAlpha")),
    );
    expect(declaration(sharedMaterial, "--material-edge")).toBe(
      String(materialDefault("materialEdge")),
    );
    expect(declaration(sharedMaterial, "--material-sheen")).toBe(
      String(materialDefault("materialSheen")),
    );
    expect(declaration(sharedMaterial, "--material-blur")).toBe(
      `${materialDefault("materialBlur")}px`,
    );
    expect(declaration(sharedMaterial, "--material-saturate")).toBe(
      String(materialDefault("materialSaturation")),
    );
    expect(declaration(sharedMaterial, "--material-tint-alpha")).toBe(
      String(materialDefault("materialTint")),
    );
    expect(declaration(sharedMaterial, "--material-ambient-tint")).toContain("var(--p-moss-edge)");
    expect(declaration(sharedMaterial, "--material-contact")).toContain(
      "var(--material-ambient-tint)",
    );
    expect(declaration(sharedMaterial, "--light-azimuth")).toBe("348deg");
    expect(declaration(sharedMaterial, "--light-span")).toBe("96");
    expect(declaration(sharedMaterial, "--light-lobe")).toBe("28");
    expect(declaration(sharedMaterial, "--light-fill-azimuth")).toBe(
      "calc(var(--light-azimuth) + 180deg)",
    );
    expect(declaration(sharedMaterial, "--light-bounce-azimuth")).toBe(
      "calc(var(--light-azimuth) + 180deg)",
    );
    expect(declaration(sharedMaterial, "--light-fill-strength")).toBe("0.28");
    expect(declaration(sharedMaterial, "--light-bounce-strength")).toBe("0.18");
    expect(declaration(sharedMaterial, "--light-ambient-tint")).toBe("0.08");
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
      expect(edge === "0 0 transparent" || edge === "var(--material-occlusion)").toBe(true);
      expect(edge).not.toContain("inset 0 0 0 1px");
      expect(edge).not.toContain("oklch(");
    }

    for (const material of ["thin", "regular", "thick", "chrome"]) {
      const shadow = declaration(sharedMaterial, `--material-${material}-shadow`);
      expect(shadow).toContain("var(--material-rim-bloom)");
      expect(shadow).toContain("var(--material-contact)");
      expect(shadow).not.toContain("inset");
      expect(shadow).not.toMatch(/\d+px\s+\d+px\s+0/);
    }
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
      "--material-rim-exit:",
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
    expect(all.match(/--[a-z0-9-]*azimuth\s*:/g) ?? []).toEqual([
      "--light-azimuth:",
      "--light-fill-azimuth:",
      "--light-bounce-azimuth:",
    ]);
    expect(declaration(sharedMaterial, "--material-ambient-tint")).not.toContain(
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
      /@media \(hover: hover\)\s*{\s*\[data-role="control"\][^{]*{\s*--hover:\s*1/,
    );
    expect(source.paint).not.toMatch(/hover[^{]*{[^}]*azimuth/);
    expect(source.paint).toMatch(
      /\[data-role="pane"\] \[data-role="card"\][\s\S]*?--surface-key-strength:\s*calc\(var\(--surface-key-raw\) \* 0\.5\)/,
    );
    for (const block of [lightMaterial, darkMaterial]) {
      expect(declaration(block, "--ambient-2")).toBe("transparent");
      expect(declaration(block, "--ambient-3")).toBe("transparent");
    }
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

    expect(declaration(sharedMaterial, "--material-chrome-edge")).toBe("var(--material-occlusion)");
    expect(declaration(sharedMaterial, "--material-occlusion")).not.toContain("0 0 0");
    expect(source.paint).not.toMatch(/conic-gradient/);
    expect(all).not.toMatch(/\b360deg\b/);
  });

  test("draws focus inside the glass, never as an outer ring", () => {
    const block = (selector: string): string => {
      const start = source.utilities.indexOf(selector);
      expect(start).toBeGreaterThan(-1);
      return source.utilities.slice(start, source.utilities.indexOf("}", start));
    };

    const hairline = "inset 0 0 0 var(--focus-width) var(--focus-color)";
    expect(source.utilities).toContain(
      `:focus-visible {\n    outline: none;\n    box-shadow: ${hairline};`,
    );

    const upgrade = block(".focus-ring:focus-visible,");
    expect(upgrade).toContain(hairline);
    expect(upgrade).toContain("color-mix(in srgb, var(--focus-color) 28%, transparent)");
    expect(upgrade).toContain("transform: scale(var(--focus-scale))");
    expect(upgrade).not.toContain("outline: var(");

    for (const selector of [
      ".focus-inset:focus-visible {",
      '.invalid-ring[aria-invalid="true"] {',
    ]) {
      expect(block(selector)).not.toContain("outline: var(");
    }

    expect(source.utilities).not.toMatch(/--focus-[a-z-]+\s*:/);
    expect(source.utilities).toMatch(
      /a\[href="#main-content"\]:focus-visible\s*{[^}]*outline:\s*var\(--focus-width\) solid/,
    );
  });

  test("emits and consumes the specular and refraction dials", () => {
    expect(declaration(sharedMaterial, "--material-specular")).toBe(
      String(materialDefault("materialSpecular")),
    );
    expect(declaration(sharedMaterial, "--material-refraction")).toBe(
      String(materialDefault("materialRefraction")),
    );
    expect(declaration(sharedMaterial, "--material-specular-reach")).toContain(
      "var(--material-specular)",
    );
    expect(source.paint).toContain("var(--material-specular)");
    expect(source.paint).toContain("var(--material-refraction)");
  });

  test("keeps the dark reflection inside the research band", () => {
    const alpha = (name: string): number => {
      const raw = declaration(darkMaterial, name);
      const match = /calc\(([\d.]+) \* var\(--material-edge\)\)/.exec(raw);
      expect(match).not.toBeNull();
      return Number(match?.[1] ?? 0);
    };
    const band = (name: string, min: number, max: number): void => {
      expect(alpha(name)).toBeGreaterThanOrEqual(min);
      expect(alpha(name)).toBeLessThanOrEqual(max);
    };

    band("--material-rim-specular", 0.8, 0.9);
    band("--material-rim-top", 0.5, 0.6);
    band("--material-rim-bright", 0.66, 0.8);
    band("--material-rim-shoulder", 0.34, 0.42);
    band("--material-rim-wall", 0.44, 0.54);
    band("--material-rim-body", 0.22, 0.28);
    band("--material-rim-occlusion", 0.4, 0.5);
    band("--material-rim-exit", 0.5, 0.6);
    band("--material-rim-fill", 0.24, 0.32);
    band("--material-rim-bloom", 0.34, 0.44);
    band("--material-rim-contact", 0.42, 0.5);

    expect(declaration(darkMaterial, "--material-rim-specular")).toContain("oklch(1 0 0");
    expect(declaration(darkMaterial, "--material-rim-wall")).toContain("oklch(0.02 0.01 145");
    expect(declaration(darkMaterial, "--material-rim-bloom")).toContain("oklch(0.86 0.03 140");
    expect(alpha("--material-rim-shoulder")).toBeLessThan(alpha("--material-rim-specular"));
    expect(alpha("--material-rim-wall")).toBeLessThan(alpha("--material-rim-specular"));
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
      "--focus-scale",
      "--selected-ink",
      "--selected-edge",
      "--selected-shadow",
      "--control-active-bg",
      "--control-active-rim",
      "--control-hover-bg",
      "--state-hover-tint",
      "--state-selected-tint",
      "--state-hover-fill",
      "--state-selected-fill",
      "--state-selected-ink",
      "--state-disabled-opacity",
      "--state-fill-rim",
      "--option-card-active-bg",
      "--accent-ink",
      "--border-subtle",
      "--danger-border",
      "--danger-text",
      "--market-up-foreground",
    ]) {
      expect(names(shared).filter((token) => token === name)).toHaveLength(1);
    }

    expect(names(dark).sort()).toEqual(names(light).sort());

    const baseDecl = (block: string): string => declaration(block, "--surface-base");
    expect(baseDecl(light)).toBe("var(--p-paper-raised)");
    expect(baseDecl(dark)).toBe("var(--p-night-raised)");
    expect(declaration(shared, "--border-subtle")).toBe("transparent");
    expect(declaration(shared, "--border")).toBe("var(--border-subtle)");
    expect(declaration(shared, "--control-border")).toBe("transparent");
    expect(declaration(shared, "--selected-edge")).toBe("transparent");
    expect(declaration(shared, "--selected-shadow")).toContain("var(--material-rim-top)");
    expect(declaration(shared, "--selected-shadow")).not.toContain("inset 0 0 0 1px");
    expect(declaration(shared, "--input")).toBe("var(--well-fill)");
  });

  test("maps every role to a legal material", () => {
    expect(SURFACE_ROLES).toHaveLength(6);
    for (const role of SURFACE_ROLES) {
      const recipe = resolveSurfaceRole(role);
      expect(MATERIALS).toContain(recipe.material);
      expect(recipe.role).toBe(role);
    }
  });

  test("paints one field edge and resolves one role for every field", () => {
    const role = (component: string): string | undefined =>
      /surfaceAttrs\(\{\s*role:\s*"([a-z]+)"/.exec(component)?.[1];
    expect(role(inputSource)).toBe("well");
    expect(role(nativeSelectSource)).toBe("well");

    const edge = declaration(sharedMaterial, "--field-edge");
    expect(edge).toContain("var(--text-primary)");
    expect(edge).toMatch(/^color-mix\(in srgb, var\(--text-primary\) \d+%, transparent\)$/);

    const fieldRule =
      source.paint.match(
        /\[data-role="well"\]:is\(\[data-slot="input"\], \[data-slot="native-select"\]\)\s*\{[^}]*}/,
      )?.[0] ?? "";
    expect(fieldRule).toContain("var(--well-shadow)");
    expect(fieldRule).toContain("inset 0 0 0 1px var(--field-edge)");
    expect(source.paint.match(/var\(--field-edge\)/g) ?? []).toHaveLength(1);
    for (const nonField of [buttonSource, segmentedSource, checkboxSource]) {
      expect(nonField).not.toContain("--field-edge");
    }
  });

  test("never blurs a control", () => {
    expect(resolveSurfaceRole("control").blur).toBe(false);
    expect(declaration(sharedMaterial, "--material-chrome-backdrop")).toBe("none");
    expect(source.paint).toMatch(/\[data-role="control"\]\s*{[^}]*--surface-backdrop:\s*none/);
  });

  test("blurs overlays once per region", () => {
    expect(resolveSurfaceRole("overlay").blur).toBe(true);
    expect(declaration(sharedMaterial, "--material-thick-backdrop")).toBe(
      "var(--material-backdrop)",
    );
    expect(declaration(source.material, "--material-backdrop")).toContain(
      "blur(calc(var(--material-blur)",
    );
    expect(declaration(sharedMaterial, "--material-blur")).toBe(
      `${materialDefault("materialBlur")}px`,
    );
    expect(source.paint).toMatch(/\[data-role="overlay"\] \[data-role="overlay"\]/);
  });

  test("blurs thin surfaces and the pane at half the shared blur", () => {
    expect(resolveSurfaceRole("pane").material).toBe("thin");
    expect(resolveSurfaceRole("pane").blur).toBe(true);
    expect(declaration(sharedMaterial, "--material-thin-backdrop")).toBe(
      "var(--material-backdrop)",
    );
    expect(source.paint).toMatch(
      /\[data-material="thin"\]\s*{[^}]*--surface-backdrop:\s*var\(--material-thin-backdrop\)/,
    );
    expect(source.paint).toMatch(/\[data-role="pane"\]\s*{[^}]*--material-blur-k:\s*0\.5/);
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

    expect(source.a11y).toMatch(/@layer components\s*\{\s*:is\(/);
    expect(source.a11y).toMatch(
      /:not\(\s*:where\(\s*\[data-state="checked"\],\s*\[data-state="active"\],\s*\[data-active\]/,
    );
    expect(source.a11y).toMatch(/:is\(\[data-role\], \.table-head\):not\(/);
    expect(checkboxSource).toContain('data-state={checked ? "checked" : "unchecked"}');
    expect(source.paint).toMatch(
      /\[data-role="control"\]:not\(\[data-semantic-fill\]\):is\([\s\S]*?--sel:\s*1/,
    );
    expect(source.paint).toMatch(/--l-control-light:\s*var\(--l-tint\),\s*var\(--l-touch\),/);
    expect(source.paint).toMatch(
      /\[data-role="well"\]\s*>\s*\[data-role="control"\]:not\([\s\S]*?box-shadow: none/,
    );
    expect(source.paint).not.toContain("border-color: var(--selected-edge)");
    expect(source.paint).not.toContain("box-shadow: var(--selected-shadow)");
  });

  test("owns one scrim and one selected ramp", () => {
    expect(all.match(/background-color:\s*var\(--scrim\)/g)).toHaveLength(1);
    expect(all.match(/--scrim:/g)).toHaveLength(2);
    expect(declaration(sharedMaterial, "--scrim-strength")).toBe("1");
    expect(source.semantic.match(/--selected-fill:/g)).toHaveLength(2);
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
    expect(declaration(lightMaterial, "--scrim")).toContain("var(--text-primary)");
    expect(declaration(lightMaterial, "--scrim")).toContain("var(--scrim-strength)");
    expect(declaration(darkMaterial, "--scrim")).toContain("var(--p-graphite-1000)");
    expect(declaration(darkMaterial, "--scrim")).toContain("var(--scrim-strength)");
  });

  test("keeps the dark identity at material defaults", () => {
    expect(declaration(sharedMaterial, "--material-alpha")).toBe(
      String(materialDefault("materialAlpha")),
    );
    expect(declaration(sharedMaterial, "--material-edge")).toBe(
      String(materialDefault("materialEdge")),
    );
    expect(declaration(sharedMaterial, "--material-sheen")).toBe(
      String(materialDefault("materialSheen")),
    );

    expect(declaration(darkMaterial, "--material-thin-fill")).toContain(
      "calc(38% * var(--material-alpha))",
    );
    expect(declaration(darkMaterial, "--material-regular-fill")).toContain(
      "calc(56% * var(--material-alpha))",
    );
    expect(declaration(darkMaterial, "--material-thick-fill")).toContain(
      "calc(74% * var(--material-alpha))",
    );
    expect(declaration(darkMaterial, "--material-chrome-fill")).toContain(
      "calc(56% * var(--material-alpha))",
    );
    expect(declaration(sharedMaterial, "--material-opaque-fill")).toBe("var(--surface-base)");
    expect(declaration(sharedMaterial, "--material-thin-backdrop")).toBe(
      "var(--material-backdrop)",
    );
    expect(declaration(sharedMaterial, "--material-regular-backdrop")).toBe(
      "var(--material-backdrop)",
    );
    expect(declaration(source.material, "--material-backdrop")).toContain("blur(");
    expect(declaration(darkMaterial, "--well-fill")).toBe(
      "color-mix(in srgb, var(--p-graphite-1000) 26%, transparent)",
    );
    expect(declaration(lightMaterial, "--material-rim-specular")).toContain(
      "calc(0.94 * var(--material-edge))",
    );
    expect(declaration(darkMaterial, "--material-rim-bounce")).toContain(
      "calc(0.18 * var(--material-edge))",
    );
    expect(declaration(lightMaterial, "--material-rim-exit")).toContain("oklch(0.3 0.02 132");
    expect(declaration(lightMaterial, "--material-rim-exit")).not.toContain("oklch(1 0 0");
    expect(declaration(darkMaterial, "--material-rim-exit")).toContain("oklch(1 0 0");
    expect(declaration(lightMaterial, "--material-rim-fill")).toContain("oklch(0.995");
    expect(declaration(darkMaterial, "--material-rim-fill")).toContain("oklch(0.92");
    expect(declaration(lightMaterial, "--material-rim-bloom")).toContain("oklch(0.95 0.02 132");
    expect(declaration(darkMaterial, "--material-rim-bloom")).toContain("oklch(0.86 0.03 140");
    expect(declaration(lightMaterial, "--well-shadow")).toContain("var(--material-rim-well)");
    expect(declaration(darkMaterial, "--well-shadow")).toContain("var(--material-rim-well)");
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
    expect(controlRule).toContain("--surface-backdrop: none");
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

    for (const material of ["thin", "regular", "thick", "chrome"]) {
      const shadow = declaration(sharedMaterial, `--material-${material}-shadow`);
      expect(shadow).toContain("var(--material-rim-bloom)");
      expect(shadow).not.toContain("inset");
    }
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

  test("scales the shared blur per surface role", () => {
    const roleRule = (role: string): string =>
      source.paint.match(new RegExp(`\\[data-role="${role}"\\][^{}]*\\{[^}]*\\}`))?.[0] ?? "";

    for (const [role, key] of [
      ["pane", "0.5"],
      ["card", "1"],
      ["overlay", "1.5"],
      ["control", "0"],
      ["well", "0"],
    ] as const) {
      expect(roleRule(role)).toContain(`--material-blur-k: ${key}`);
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
    expect(reduced).toContain("background-color: var(--surface-base)");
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
