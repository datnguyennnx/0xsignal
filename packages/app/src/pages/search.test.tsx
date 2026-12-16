/// <reference types="bun-types" />
import "../../test/setup";
import { afterAll, afterEach, describe, expect, test } from "bun:test";
import type { AggregatedMarket } from "@0xsignal/shared";
import { MemoryRouter } from "react-router";

import { market } from "@/test/fixtures";
import { stubModule } from "../../test/isolate";
import { cleanup, renderDom, renderMarkup } from "../../test/render";

const marketList: readonly AggregatedMarket[] = [
  market({
    coin: "BTC",
    rawCoin: "BTC",
    displaySymbol: "BTC-USDC",
    name: "BTC",
    markPx: "100",
    prevDayPx: "98",
    dayNtlVlm: "2000000",
  }),
];
const noop = (): void => undefined;

let formFactor: "compact" | "medium" | "expanded" = "compact";
let tradeListStatus: "ready" | "loading" = "ready";

const formFactorModule = await import("@/lib/form-factor");
const formFactorHookModule = await import("@/lib/form-factor/use-form-factor");
const tradeListModule = await import("@/features/trade/hooks/use-trade-list");

const scopes = [
  stubModule(formFactorModule, () => ({ useFormFactor: () => formFactor })),
  stubModule(formFactorHookModule, () => ({ useFormFactor: () => formFactor })),
  stubModule(tradeListModule, () => ({
    useTradeList: () =>
      tradeListStatus === "loading"
        ? {
            data: undefined,
            state: { status: "loading" },
            isLoading: true,
            isPending: true,
            isError: false,
            error: null,
            refetch: noop,
          }
        : {
            data: { assets: marketList },
            state: { status: "ready", data: { assets: marketList }, stale: false },
            isLoading: false,
            isPending: false,
            isError: false,
            error: null,
            refetch: noop,
          },
  })),
];

const { SearchPage } = await import("./search");

function renderSearch() {
  return renderDom(
    <MemoryRouter initialEntries={["/search"]}>
      <SearchPage />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  tradeListStatus = "ready";
});

afterAll(() => {
  for (const scope of scopes) scope.restore();
});

describe("SearchPage", () => {
  test("compact and medium render the mobile page with title and search field", () => {
    for (const factor of ["compact", "medium"] as const) {
      formFactor = factor;
      const view = renderSearch();

      expect(view.getByRole("heading", { name: "Search" })).toBeDefined();
      expect(view.getByRole("searchbox", { name: "Search markets and pages" })).toBeDefined();
      expect(view.container.querySelector("[data-mobile-search-page]")).not.toBeNull();
      expect(view.container.querySelector("[data-desktop-search]")).toBeNull();
      view.unmount();
    }
  });

  test("expanded loading renders section-card skeletons with a sr-only status", () => {
    formFactor = "expanded";
    tradeListStatus = "loading";
    const view = renderSearch();

    const skeleton = view.container.querySelector<HTMLElement>("[data-search-skeleton]");
    expect(skeleton).not.toBeNull();
    const output = skeleton!.querySelector("output");
    expect(output?.className).toContain("sr-only");
    expect(output?.getAttribute("aria-busy")).toBe("true");
    expect(output?.getAttribute("aria-live")).toBe("polite");
    expect(output?.textContent).toBe("Loading markets…");
    expect(view.container.textContent).toContain("Loading markets…");
    expect(skeleton!.querySelectorAll("[data-search-card]")).toHaveLength(2);
    const rows = [...skeleton!.querySelectorAll<HTMLElement>("[data-search-skeleton-row]")];
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      expect(row.className).toContain("min-h-(--nav-slot-h)");
      expect(row.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThanOrEqual(3);
    }
  });

  test("compact loading renders the market picker skeleton with the real row shape", () => {
    formFactor = "compact";
    tradeListStatus = "loading";
    const view = renderSearch();

    const skeleton = view.container.querySelector<HTMLElement>("[data-market-picker-skeleton]");
    expect(skeleton).not.toBeNull();
    const rows = [...skeleton!.querySelectorAll<HTMLElement>("[data-picker-skeleton-row]")];
    expect(rows).toHaveLength(8);
    const first = rows[0]!;
    expect(first.className).toContain("grid-cols-[44px_minmax(0,1fr)]");
    expect(first.className).toContain("min-h-[3.25rem]");
    expect(first.innerHTML).toContain("grid-cols-[minmax(0,1fr)_auto]");
    expect(first.innerHTML).toContain("pe-(--app-page-pad)");
    expect(first.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(5);
    expect(first.querySelector('[data-role="well"]')).toBeNull();
    const output = view.container.querySelector("output[aria-busy='true']");
    expect(output?.className).toContain("sr-only");
  });

  test("expanded renders the desktop fallback with unified sections and no tabs", () => {
    formFactor = "expanded";
    const view = renderSearch();

    expect(view.getByRole("heading", { name: "Search" })).toBeDefined();
    expect(view.getByRole("searchbox", { name: "Search markets and pages" })).toBeDefined();
    expect(view.container.querySelector("[data-desktop-search]")).not.toBeNull();
    expect(view.container.querySelector("[data-mobile-search-page]")).toBeNull();
    expect(view.queryByRole("tablist")).toBeNull();
    expect(view.queryByRole("tab")).toBeNull();

    const sections = [...view.container.querySelectorAll<HTMLElement>("[data-search-section]")].map(
      (section) => section.dataset.searchSection,
    );
    expect(sections).toEqual(["pages", "markets"]);
    expect(view.getByRole("heading", { name: "Pages" })).toBeDefined();
    expect(view.getByRole("heading", { name: "Markets" })).toBeDefined();
    expect(
      [...view.container.querySelectorAll<HTMLElement>("[data-page]")].map(
        (row) => row.dataset.page,
      ),
    ).toEqual(["/trade", "/portfolio", "/whales", "/calendar", "/alerts", "/settings", "wallet"]);
    expect(view.container.querySelector('[data-market-row="BTC"]')).not.toBeNull();

    const cards = [...view.container.querySelectorAll<HTMLElement>("[data-search-card]")];
    expect(cards).toHaveLength(2);
    for (const card of cards) {
      expect(card.className).toContain("rounded-(--radius-panel)");
      expect(card.className).toContain("bg-(--surface-elevated)");
      expect(card.className).toContain("overflow-hidden");
      expect(card.className).not.toContain("backdrop");
    }
    expect(
      view.container.querySelectorAll(
        "[data-search-card] [data-material], [data-search-card] [data-glass]",
      ),
    ).toHaveLength(0);

    const pagesSection = view.container.querySelector<HTMLElement>(
      '[data-search-section="pages"]',
    )!;
    const marketsSection = view.container.querySelector<HTMLElement>(
      '[data-search-section="markets"]',
    )!;
    const pageRows = [...pagesSection.querySelectorAll<HTMLElement>("[data-search-row]")];
    const marketRows = [...marketsSection.querySelectorAll<HTMLElement>("[data-search-row]")];
    expect(pageRows).toHaveLength(7);
    expect(marketRows).toHaveLength(1);
    for (const row of [...pageRows, ...marketRows]) {
      expect(row.className).toContain("after:inset-x-(--space-3)");
      expect(row.className).toContain("after:bg-(--border-subtle)");
      expect(row.className).toContain("last:after:hidden");
    }

    for (const section of [pagesSection, marketsSection]) {
      const heading = section.querySelector("h2")!;
      expect(heading.className).toContain("uppercase");
      expect(heading.className).toContain("text-muted-foreground");
    }

    const tradeRow = pagesSection.querySelector<HTMLElement>('[data-page="/trade"]')!;
    expect(tradeRow.className).toContain("min-h-[4rem]");
    expect(tradeRow.className).toContain("px-(--space-3)");
    expect(tradeRow.querySelector<HTMLElement>("span")?.className).toContain("bg-(--well-fill)");
    const subtitle = [...tradeRow.querySelectorAll<HTMLElement>("span")].find(
      (node) => node.textContent === "Charts, order book and quick trade",
    );
    expect(subtitle?.className).toContain("text-secondary-foreground");
  });

  test("asset detail skeleton renders the mobile shell single column or the desktop layouts", async () => {
    const { AssetDetailSkeleton } = await import("@/components/asset-detail-skeleton");

    formFactor = "compact";
    const mobile = renderMarkup(<AssetDetailSkeleton />);
    expect(mobile).toContain('data-skeleton-layout="mobile"');
    expect(mobile).toContain("h-[40dvh]");
    expect(mobile).not.toContain("grid-cols-[7fr_3fr]");

    formFactor = "expanded";
    const desktop = renderMarkup(<AssetDetailSkeleton />);
    expect(desktop).not.toContain('data-skeleton-layout="mobile"');
    expect(desktop).toContain("grid-cols-[7fr_3fr]");
    expect(desktop).toContain("grid-rows-[minmax(0,3fr)_minmax(0,1fr)]");
    expect(desktop).toContain("gap-2");
    expect(desktop).toContain("h-[clamp(18rem,52dvh,30rem)]");
    expect(desktop).toContain("type-label");
    expect(desktop).toContain("type-data");
  });
});
