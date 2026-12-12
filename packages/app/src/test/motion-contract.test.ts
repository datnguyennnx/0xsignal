/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

function source(path: string): string {
  return readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), "utf8");
}

const dialog = source("components/ui/dialog.tsx");
const sidePanel = source("components/side-panel.tsx");
const marketRow = source("features/asset-detail/mobile/market-picker/market-picker-row.tsx");

const RAW_DURATION = /duration-\[[^\]]*ms\]|\[[^\]]*\b\d+ms\b[^\]]*\]/;

describe("component motion tokens", () => {
  test("dialog fades through role tokens without raw durations", () => {
    expect(dialog).toContain("data-open:duration-(--dur-fade)");
    expect(dialog).toContain("data-closed:duration-(--dur-scrim)");
    expect(dialog).not.toMatch(RAW_DURATION);
    expect(dialog).toContain("pointer-fine:data-starting-style:transform-none!");
    expect(dialog).toContain("pointer-fine:data-ending-style:transform-none!");
  });

  test("side panel reads the shared exit token instead of a literal beat", () => {
    expect(sidePanel).toContain('readRootToken("--dur-fast")');
    expect(sidePanel).toContain("duration-(--dur-fast)");
    expect(sidePanel).not.toMatch(RAW_DURATION);
    expect(sidePanel).not.toMatch(/\bconst PANEL_EXIT_MS\s*=/);
  });

  test("market rows transition on the shared state beat", () => {
    expect(marketRow).toContain("transition-colors");
    expect(marketRow).toContain("duration-(--dur-fast)");
    expect(marketRow).not.toMatch(RAW_DURATION);
  });
});
