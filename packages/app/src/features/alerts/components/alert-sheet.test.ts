/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { buildQuickRule, shiftPriceByPercent } from "../lib/rule-build";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

const dialogSource = read("../../../components/ui/dialog.tsx");
const sheetSource = read("./alert-sheet.tsx");
const alertDialogSource = read("./alert-sheet-dialog.tsx");
const alertsPage = read("./alerts-page-views.tsx");
const fullFooter = read("./full-alert-footer.tsx");
const quickFooter = read("./quick-alert-footer.tsx");

describe("quick alert rule", () => {
  test("maps the repeat checkbox and the percent chips onto a price rule", () => {
    const once = buildQuickRule({
      symbol: "BTC",
      operator: "above",
      value: 101_000,
      repeatEvery10Min: false,
    });
    expect(once).toMatchObject({
      kind: "price",
      once: true,
      cooldown_seconds: 0,
      for_seconds: 0,
      expires_at: null,
      condition: { subject: "price:BTC", op: "gte", value: 101_000 },
    });

    const repeated = buildQuickRule({
      symbol: "BTC",
      operator: "below",
      value: 95_000,
      repeatEvery10Min: true,
    });
    expect(repeated).toMatchObject({ once: false, cooldown_seconds: 600 });

    expect(shiftPriceByPercent(100_000, 1)).toBe(101_000);
    expect(shiftPriceByPercent(100_000, 5)).toBe(105_000);
    expect(shiftPriceByPercent(100_000, -1)).toBe(99_000);
    expect(shiftPriceByPercent(100_000, -5)).toBe(95_000);
  });
});

describe("alert chrome", () => {
  test("builds dialog chrome from the spacing ladder", () => {
    expect(dialogSource).not.toMatch(/\b(?:px-6|pt-5|pb-4|pb-6|pt-4|pb-5|space-y-5)\b/);

    const horizontal = dialogSource.match(/px?-\(--(?:panel-pad|space-4)\)/g) ?? [];
    expect(horizontal.length).toBeGreaterThanOrEqual(3);
    expect(dialogSource).toMatch(/type-(?:title|heading)/);
    expect(dialogSource).not.toContain("text-lg");
  });

  test("keeps one page title above the alert list and one sheet title", () => {
    expect((alertsPage.match(/<h1\b/g) ?? []).length).toBe(1);
    const heading = /<h1[^>]*className="([^"]*)"/.exec(alertsPage)?.[1] ?? "";
    expect(heading).toContain("type-title");
    expect(alertsPage).not.toContain("text-xl");

    expect((alertDialogSource.match(/<DialogTitle\b/g) ?? []).length).toBe(1);
    expect(sheetSource).toContain("quickTitle");
    expect(sheetSource).toContain('"New alert"');
    expect(sheetSource).not.toContain("text-lg");
  });

  test("allows one primary CTA per alert footer", () => {
    for (const footer of [fullFooter, quickFooter]) {
      expect(footer).not.toContain('variant="accent"');
      const primary = footer.match(/variant="(?:cta|default)"/g) ?? [];
      expect(primary).toHaveLength(1);
    }
  });
});
