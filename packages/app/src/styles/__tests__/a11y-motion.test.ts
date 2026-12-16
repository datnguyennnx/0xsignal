/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

function read(name: string): string {
  return readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
}

const a11y = read("a11y.css");
const utilities = read("utilities.css");
const tokens = read("tokens.scale.css");
const index = readFileSync(new URL("../../index.css", import.meta.url), "utf8");

const REDUCED_AT = a11y.indexOf("@media (prefers-reduced-motion: reduce)");
const reduced = a11y.slice(REDUCED_AT);

const EXIT_SELECTOR = '[data-sonner-toast][data-removed="true"]';

type Rule = { selector: string; body: string };

function rules(source: string): Rule[] {
  return [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selector: (match[1] ?? "").trim(),
    body: match[2] ?? "",
  }));
}

function selectors(rule: Rule): string[] {
  return rule.selector.split(",").map((part) => part.trim());
}

function owns(rule: Rule, selector: string): boolean {
  return selectors(rule).includes(selector);
}

function tier(selector: string): number {
  return (selector.match(/#[\w-]+|\.[\w-]+|\[[^\]]+\]|:(?!:)[\w-]+/g) ?? []).length;
}

const exitRules = rules(reduced).filter((rule) => owns(rule, EXIT_SELECTOR));
const utilityExit = rules(utilities).find((rule) => owns(rule, EXIT_SELECTOR));

describe("removed toast under reduced motion", () => {
  test("suppresses the exit animation and transition", () => {
    expect(exitRules).not.toHaveLength(0);
    for (const rule of exitRules) {
      expect(rule.body).toMatch(/animation:\s*none\s*;/);
      expect(rule.body).toMatch(/transition:\s*none\s*;/);
    }
  });

  test("out-specifies the utilities exit rule and loads after it", () => {
    expect(utilityExit).toBeDefined();
    expect(utilityExit?.body).toContain("transition: --mat var(--motion-exit) var(--ease-out);");
    expect(utilityExit?.body ?? "").not.toContain("animation");
    for (const rule of exitRules) {
      expect(tier(rule.selector)).toBeGreaterThanOrEqual(2);
      expect(rule.selector).not.toContain("@layer");
    }
    expect(index.indexOf('"./styles/utilities.css"')).toBeLessThan(
      index.indexOf('"./styles/a11y.css"'),
    );
  });

  test("kills the utilities overlay transition under reduced motion", () => {
    const quiet = rules(utilities).filter(
      (rule) =>
        rule.selector.includes('[data-slot="dialog-content"]') &&
        rule.body.replaceAll(/\s+/g, " ").trim() === "transition: none;",
    );
    expect(quiet).toHaveLength(1);
    expect(quiet.at(0)?.selector).toContain("[data-sonner-toast]");
  });

  test("keeps the toast surface flattened", () => {
    for (const rule of exitRules) {
      expect(rule.body).not.toMatch(/background-image\s*:/);
      expect(rule.body).not.toMatch(/backdrop-filter\s*:/);
      expect(rule.body).not.toMatch(/box-shadow\s*:/);
    }
    expect(a11y).toMatch(/\[data-sonner-toast\] \{[\s\S]*?\n\s+backdrop-filter: none;/);
  });
});

describe("reduced motion scope", () => {
  test("still dissolves the dialog and toast entrances", () => {
    for (const selector of [
      '[data-slot="dialog-content"]',
      '[data-slot="dropdown-menu-content"]',
      '[data-slot="popover-content"]',
      '[data-slot="tooltip-content"]',
      "[data-sonner-toast]",
    ]) {
      expect(reduced).toContain(selector);
    }
    const entry = rules(reduced).find((rule) => rule.selector.includes(":is("));
    expect(entry?.body).toContain("animation: none");
    expect(reduced).toContain(".segmented-indicator");
  });

  test("only ever disables animation", () => {
    const animations = [...reduced.matchAll(/animation:\s*([^;]+);/g)].map((match) =>
      (match[1] ?? "").trim(),
    );
    expect(animations.length).toBeGreaterThan(0);
    for (const value of animations) expect(value.startsWith("none")).toBe(true);
  });
});

describe("reduced motion recipe", () => {
  test("collapses every spring and keeps the cross-fade on the surface", () => {
    for (const match of reduced.matchAll(/--spring-[\w-]+:\s*([^;]+);/g)) {
      expect(match[1]?.trim()).toBe("ease-out");
    }
    expect(reduced).toContain("transition: --mat var(--dur-fast) linear;");
    expect(reduced).toContain("--motion-state-active:");
  });

  test("no reduced overlay recipe transitions transform", () => {
    for (const role of ["--motion-overlay-enter", "--motion-overlay-exit"]) {
      const pattern = new RegExp(`${role}:\\s*([^;]+);`);
      const value = pattern.exec(reduced)?.[1] ?? "";
      expect(value).not.toContain("transform");
      expect(value).toContain("linear");
    }
  });
});

describe("skeleton pulse and region enter", () => {
  test("animations are opacity/transform-only and reduced motion disables them", () => {
    const skeleton = readFileSync(
      new URL("../../components/ui/skeleton.tsx", import.meta.url),
      "utf8",
    );
    const region = readFileSync(new URL("../../components/region.tsx", import.meta.url), "utf8");
    expect(skeleton).toContain('aria-hidden="true"');
    expect(skeleton).toContain("state-delay");
    expect(region).toContain("state-enter");
    const reducedUtilities = utilities.slice(
      utilities.indexOf("@media (prefers-reduced-motion: reduce)"),
    );
    expect(reducedUtilities).toMatch(/\.state-delay\s*\{\s*animation:\s*none;\s*\}/);
    expect(reducedUtilities).toMatch(/\.state-enter\s*\{\s*animation:\s*none;\s*\}/);
    expect(reduced).toContain(".state-enter");
    for (const name of ["state-delay-pulse", "state-enter"]) {
      const body =
        new RegExp(`@keyframes\\s+${name}\\s*\\{([\\s\\S]*?)\\n\\}`).exec(utilities)?.[1] ?? "";
      expect(body).toContain("opacity");
      expect(body).not.toMatch(/--|width:|height:|top:|left:|background/);
    }
  });
});

describe("chart attribution tap target", () => {
  const logo = 'a[id="tv-attr-logo"]';
  const anchor = rules(utilities).find((rule) => owns(rule, logo));
  const box = rules(utilities).find((rule) => owns(rule, `${logo}::after`));

  test("targets the runtime logo by the id the library injects", () => {
    expect(anchor?.selector).toBe(logo);
    expect(box?.selector).toBe(`${logo}::after`);
  });

  test("anchors the runtime logo without moving it", () => {
    expect(anchor?.body).toContain("position: relative;");
    expect(anchor?.body).not.toMatch(/(?:^|\s)(?:width|height|inset|translate):/);
  });

  test("expands only the hit box to the 44px hit minimum", () => {
    expect(box).toBeDefined();
    expect(box?.body).toContain('content: "";');
    expect(box?.body).toContain("position: absolute;");
    expect(box?.body).toContain("top: 50%;");
    expect(box?.body).toContain("left: 50%;");
    expect(box?.body).toContain("width: 100%;");
    expect(box?.body).toContain("height: 100%;");
    expect(box?.body).toContain("min-width: var(--hit-min);");
    expect(box?.body).toContain("min-height: var(--hit-min);");
    expect(box?.body).toContain("translate: -50% -50%;");
    expect(box?.body).not.toMatch(/\d+px/);
  });

  test("resolves the token to 44px on a coarse pointer", () => {
    const declared = /--hit-min:\s*([\d.]+)rem;/.exec(tokens)?.[1] ?? "";
    expect(Number(declared) * 16).toBe(44);
    expect(tokens).toMatch(/@media \(pointer: coarse\) \{[\s\S]*?--hit-min: 2\.75rem;/);
  });

  test("never hides or shrinks the attribution", () => {
    for (const rule of [anchor, box]) {
      expect(rule?.body).not.toMatch(/display:\s*none|visibility:\s*hidden|opacity:\s*0/);
    }
  });
});
