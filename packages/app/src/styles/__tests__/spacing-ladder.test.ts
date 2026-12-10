/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const scale = read("tokens.scale.css");
const pageShell = readFileSync(new URL("../../components/page-shell.tsx", import.meta.url), "utf8");
const mainLayout = readFileSync(new URL("../../layouts/main-layout.tsx", import.meta.url), "utf8");
const sidePanel = readFileSync(new URL("../../components/side-panel.tsx", import.meta.url), "utf8");

const STANDARD_PAGES = [
  "asset-detail",
  "alerts",
  "calendar",
  "portfolio",
  "settings",
  "whale-detail",
  "whales",
] as const;

const pages = new Map(
  STANDARD_PAGES.map((name) => [
    name,
    readFileSync(new URL(`../../pages/${name}.tsx`, import.meta.url), "utf8"),
  ]),
);

const DEAD_TOKENS = [
  "--panel-pad-form",
  "--form-stack-gap",
  "--form-field-break",
  "--tab-gap",
  "--tab-pad-x",
  "--table-cell-pad-x",
  "--table-cell-pad-y",
] as const;

const BASE = scale.slice(scale.indexOf("--space-6"), scale.indexOf("@media"));

function declarations(name: string): string[] {
  return [...BASE.matchAll(new RegExp(`${name}(?![\\w-])\\s*:\\s*([^;]+);`, "g"))].map((match) =>
    (match[1] ?? "").replaceAll(/\s+/g, " ").trim(),
  );
}

describe("spacing ladder", () => {
  test("lets the shell own the page pad and keeps standard pages bare", () => {
    expect(mainLayout).toContain("p-(--app-page-pad)");
    expect(sidePanel).toContain("p-(--app-page-pad)");

    const padded = [...pages].filter(([, source]) => source.includes("p-(--app-page-pad)"));
    expect(padded.map(([name]) => name)).toEqual([]);

    const references = [...pages].filter(([, source]) => source.includes("app-page-pad"));
    expect(references.map(([name]) => name)).toEqual([]);

    const framed = [...pages].filter(([, source]) => /\bp-panel\b/.test(source));
    expect(framed.map(([name]) => name)).toEqual([]);
  });

  test("routes sections through 2.1rem, panel gaps through 1.4rem, and panel padding through 0.875rem", () => {
    expect(declarations("--section-gap")).toEqual(["var(--space-6)"]);
    expect(declarations("--app-page-gap")).toEqual(["var(--space-6)"]);
    expect(declarations("--panel-gap")).toEqual(["var(--space-4)"]);
    expect(declarations("--panel-pad")).toEqual(["calc(0.875rem * var(--density-k))"]);
    expect(declarations("--app-page-pad")).toEqual(["var(--panel-pad)"]);

    expect(scale).toContain("--space-6: calc(2.1rem * var(--density-k, 1));");
    expect(scale).toContain("--space-4: calc(1.4rem * var(--density-k, 1));");

    expect(pageShell).toContain("gap-section");
    expect(pageShell).not.toContain("p-panel");
  });

  test("drops every token nothing consumes", () => {
    const present = DEAD_TOKENS.filter((name) => scale.includes(name));
    expect(present).toEqual([]);
  });
});
