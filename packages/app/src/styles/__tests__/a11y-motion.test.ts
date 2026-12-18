/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

function read(name: string): string {
  return readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
}

const utilities = read("utilities.css");
const tokens = read("tokens.scale.css");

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
