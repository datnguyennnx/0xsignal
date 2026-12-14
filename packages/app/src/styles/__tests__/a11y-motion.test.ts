/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { motionFor, REDUCED_MOTION, reducedMotionCss } from "../../lib/motion/adaptive";

function read(name: string): string {
  return readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
}

const a11y = read("a11y.css");
const utilities = read("utilities.css");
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

describe("the one reduced-motion map", () => {
  const ROLES = ["state", "overlay", "drag", "light", "theme", "skeleton"] as const;

  test("answers every role without travel or overshoot", () => {
    expect(Object.keys(REDUCED_MOTION).sort()).toEqual([...ROLES].sort());
    for (const role of ROLES) {
      expect({ role, travel: REDUCED_MOTION[role].travel }).toEqual({ role, travel: false });
      expect({ role, overshoot: REDUCED_MOTION[role].overshoot }).toEqual({
        role,
        overshoot: false,
      });
    }
  });

  test("is instant where a value changes and 120ms where a surface arrives", () => {
    for (const role of ["state", "drag", "light", "theme", "skeleton"] as const) {
      expect({ role, ms: REDUCED_MOTION[role].ms }).toEqual({ role, ms: 0 });
    }
    expect(REDUCED_MOTION.overlay.ms).toBe(120);
    expect(REDUCED_MOTION.overlay.crossFade).toBe(true);
  });

  test("defers to the authored motion when the person did not ask", () => {
    expect(motionFor(true)).toBe(REDUCED_MOTION);
    expect(motionFor(false)).toBeNull();
  });

  test("is the same declarations a11y.css carries", () => {
    const flat = reduced.replaceAll(/\s+/g, " ");
    const declarations = reducedMotionCss()
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.startsWith("--"));

    expect(declarations).toHaveLength(11);
    for (const declaration of declarations) expect(flat).toContain(declaration);
  });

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
