/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";
import { renderMarkup } from "../../../../test/render";

import { PortfolioSummaryHeader } from "./portfolio-summary-header";
import { PortfolioSummarySkeleton } from "./portfolio-summary-sections";
import { PortfolioSummaryGate } from "./portfolio-summary-states";

const EMPTY_COPY = {
  title: "Connect your wallet",
  description: "Connect your wallet to see your portfolio.",
};

const ignorePeriod = (): void => undefined;

const gate = (state: Parameters<typeof PortfolioSummaryGate>[0]["state"]): string =>
  renderMarkup(
    <PortfolioSummaryGate state={state} empty={EMPTY_COPY}>
      {() => null}
    </PortfolioSummaryGate>,
  );

describe("PortfolioSummaryGate", () => {
  test("empty renders the caller's copy inside the summary surface", () => {
    const html = gate({ status: "empty", reason: "first-use" });

    expect(html).toContain("Connect your wallet");
    expect(html).toContain("Connect your wallet to see your portfolio.");
  });

  test("idle and loading both render the same skeleton as the loaded-card placeholder", () => {
    const skeleton = renderMarkup(<PortfolioSummarySkeleton />);

    expect(gate({ status: "idle" })).toContain(skeleton);
    expect(gate({ status: "loading" })).toContain(skeleton);
  });

  test("error renders the retryable portfolio error", () => {
    const failed = { status: "error", error: new Error("portfolio failed") } as const;

    expect(gate(failed)).toContain("Unable to load portfolio");
    expect(gate(failed)).toContain("One or more portfolio requests failed");
  });
});

describe("PortfolioSummaryHeader", () => {
  test("renders the scope label without a second timeframe control", () => {
    const html = renderMarkup(
      <PortfolioSummaryHeader selectedPeriod="month" onPeriodChange={ignorePeriod} />,
    );

    expect(html).toContain("Perps + Spot + Vaults");
    expect(html).not.toContain('aria-label="Timeframe"');
    expect(html).not.toContain('role="radiogroup"');
    expect(html).not.toContain('type="radio"');
    expect(html).not.toContain("<select");
    expect(html).not.toContain("<option");
    expect(html).not.toContain("1D");
    expect(html).not.toContain("7D");
    expect(html).not.toContain("30D");
  });

  test("leaves period selection to the chart-owned timeframe control", () => {
    let changes = 0;
    const html = renderMarkup(
      <PortfolioSummaryHeader
        selectedPeriod="week"
        onPeriodChange={() => {
          changes += 1;
        }}
      />,
    );

    expect(html).not.toContain('aria-label="Timeframe"');
    expect(html).not.toContain('type="radio"');
    expect(changes).toBe(0);
  });

  test("expanded also omits the native timeframe select", () => {
    const html = renderMarkup(
      <PortfolioSummaryHeader selectedPeriod="month" onPeriodChange={ignorePeriod} />,
    );

    expect(html).toContain("Perps + Spot + Vaults");
    expect(html).not.toContain('aria-label="Timeframe"');
    expect(html).not.toContain("<select");
    expect(html).not.toContain("<option");
    expect(html).not.toContain('role="radiogroup"');
  });
});
