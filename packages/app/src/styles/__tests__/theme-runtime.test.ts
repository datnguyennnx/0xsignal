/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { hexOf, lookups, tokenColor, type Mode } from "./oklab-ab";

const HTML = readFileSync(new URL("../../../index.html", import.meta.url), "utf8");
const MANIFEST = readFileSync(new URL("../../../public/site.webmanifest", import.meta.url), "utf8");

const MAP = lookups();
const canvas = (mode: Mode): string => hexOf(tokenColor(MAP[mode], "--surface-canvas"));

const chromeTags = [
  ...HTML.matchAll(
    /<meta name="theme-color" media="\(prefers-color-scheme: (light|dark)\)" content="([^"]+)" \/>/g,
  ),
].map((match) => ({ media: match[1], content: match[2] }));

describe("browser chrome follows the palette", () => {
  test("tags the chrome color per scheme", () => {
    expect(chromeTags.map((tag) => tag.media)).toEqual(["light", "dark"]);
    expect(chromeTags[0]?.content).toBe(canvas("light"));
    expect(chromeTags[1]?.content).toBe(canvas("dark"));
  });

  test("ships the light canvas as the manifest field", () => {
    const manifest = JSON.parse(MANIFEST) as { theme_color: string; background_color: string };
    expect(manifest.theme_color).toBe(canvas("light"));
    expect(manifest.background_color).toBe(canvas("light"));
  });
});
