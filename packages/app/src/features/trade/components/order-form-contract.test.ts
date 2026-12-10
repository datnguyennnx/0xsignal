/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";

import { renderMarkup } from "../../../../test/render";
import { OrderFormSummary } from "./order-form-summary";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

const fields = read("./order-form-fields.tsx");
const sizeField = read("./order-size-field.tsx");
const slider = read("../../../components/ui/slider.tsx");

function toggleBlock(side: "buy" | "sell"): string {
  const at = fields.indexOf(`pressed={side === "${side}"}`);
  return fields.slice(fields.lastIndexOf("<Toggle", at), fields.indexOf("</Toggle>", at));
}

const SIDE_WELL = /<Surface[\s\S]*?surfaceRole="well"[\s\S]*?>/.exec(fields)?.[0] ?? "";

const NEUTRAL_FILL =
  /(?:bg-secondary|bg-muted|bg-(?:\(--)?(?:secondary|option-card-bg|state-hover-fill|well-fill|surface-base))/;

describe("order form contract", () => {
  test("paints the sell side with danger ink on a neutral fill", () => {
    const sell = toggleBlock("sell");
    expect(sell).toMatch(/text-(?:destructive|\(--destructive\))/);
    expect(sell).toMatch(NEUTRAL_FILL);
    expect(sell).not.toMatch(/aria-pressed:bg-loss\b/);
    expect(sell).not.toMatch(/(?:^|:)bg-loss\b/);
  });

  test("paints the buy side with gain ink on the same neutral fill", () => {
    const buy = toggleBlock("buy");
    expect(buy).toMatch(/text-(?:gain|\(--gain\))/);
    expect(buy).toMatch(NEUTRAL_FILL);
    expect(buy).not.toMatch(/aria-pressed:bg-gain\b/);
    expect(buy).not.toMatch(/(?:^|:)bg-gain\b/);
  });

  test("leaves the selected paint and the step rim to the glass state layer", () => {
    for (const side of ["buy", "sell"] as const) {
      expect(toggleBlock(side)).not.toMatch(/aria-pressed:(?:bg-|shadow-\[)/);
    }
  });

  test("splits buy and sell into equal sides on the 8px control gap", () => {
    expect(SIDE_WELL).toContain("gap-(--control-gap)");
    expect(SIDE_WELL).not.toMatch(/\bgap-1\b/);
    expect(toggleBlock("buy")).toContain("flex-1");
    expect(toggleBlock("sell")).toContain("flex-1");
  });

  test("keeps one primary CTA on the order summary", () => {
    const markup = renderMarkup(
      createElement(OrderFormSummary, {
        orderValue: 100,
        marginRequired: 10,
        sizeAsset: "USDC",
        canPlace: true,
        isPending: false,
        onPlaceOrder: () => {},
      }),
    );

    expect(markup).toContain("Place Order");
    expect(markup).toContain("bg-primary");
    expect(markup).toContain("text-primary-foreground");
    expect(markup).not.toContain("bg-info");
    expect(markup).not.toContain("bg-accent");
    expect((markup.match(/>\s*Place Order\s*</g) ?? []).length).toBe(1);
  });

  test("hovers the slider with the neutral hover layer instead of brightening moss", () => {
    expect(sizeField).not.toContain("hover:brightness");
    expect(slider).not.toContain("hover:brightness");
    expect(`${sizeField}\n${slider}`).toMatch(
      /hover:bg-(?:\(--(?:control-hover-bg|state-hover-fill|state-hover-tint)\)|secondary|muted)/,
    );
  });
});
