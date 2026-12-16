/// <reference types="bun-types" />
import "../../../../test/setup";

import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import type { WhalePosition } from "@0xsignal/shared";

import { PanelActionsContext } from "@/components/app-side-panel-context";
import { position } from "../../../test/fixtures";
import { stubModule, type ModuleStubScope } from "../../../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../../../test/render";
import type { AsyncState } from "@/lib/async-state";

import * as whalePositionsModule from "@/features/whales/hooks/use-whale-positions";
import * as metaModule from "@/features/trade/hooks/use-hyperliquid-meta";
import * as formFactorModule from "@/lib/form-factor";

import { MobileWhalePositionList } from "./mobile-whale-position-list";

type View = ReturnType<typeof renderDom>;
type FormFactor = "compact" | "medium" | "expanded";

const LONG_WHALE = "0x00000000000000000000000000000000000000a1";
const SHORT_WHALE = "0x00000000000000000000000000000000000000b2";

const ROWS: readonly WhalePosition[] = [
  position({
    userAddress: LONG_WHALE,
    coin: "BTC",
    side: "buy",
    size: 2,
    notionalUsd: 120_000,
    entryPx: "60000",
    markPrice: "62000",
    liquidationPx: "50000",
    marginUsd: 5_000,
    leverageType: "cross",
    fundingFee: 12.5,
    unrealizedPnl: 4_000,
    unrealizedPnlPct: 12.5,
    entryTime: "2026-01-01T00:00:00.000Z",
  }),
  position({
    userAddress: SHORT_WHALE,
    coin: "ETH",
    side: "sell",
    size: 10,
    notionalUsd: 80_000,
    entryPx: "3000",
    markPrice: "2900",
    liquidationPx: "3400",
    marginUsd: 2_000,
    leverageType: "isolated",
    fundingFee: 200,
    unrealizedPnl: -1_000,
    unrealizedPnlPct: -5,
    entryTime: "2026-01-02T00:00:00.000Z",
  }),
];

let formFactor: FormFactor = "compact";
let whaleState: AsyncState<WhalePosition[]> = { status: "ready", data: [...ROWS], stale: false };
let hasNextPage = false;
let isFetchingNextPage = false;
let refetch = mock((): Promise<void> => Promise.resolve());
let fetchNextPage = mock((): Promise<void> => Promise.resolve());
const stateCalls: Array<{ query: Record<string, unknown>; hasActiveFilters: boolean }> = [];
let panelCalls: Array<[string, string]> = [];

const panelActions = {
  openPanel: (kind: string, id: string): void => {
    panelCalls.push([kind, id]);
  },
  closePanel: (): void => undefined,
};

function useWhalePositionsStateStub(query: Record<string, unknown> = {}, hasActiveFilters = false) {
  stateCalls.push({ query, hasActiveFilters });
  return { state: whaleState, refetch, hasNextPage, fetchNextPage, isFetchingNextPage };
}

function useHyperliquidMetaStub() {
  return { meta: [] };
}

interface Observation {
  readonly node: Element;
  readonly root: Element | Document | null;
  readonly notify: () => void;
}

const observations: Observation[] = [];
const priorIntersectionObserver = Reflect.get(globalThis, "IntersectionObserver");

class RecordingIntersectionObserver {
  readonly root: Element | Document | null;
  readonly callback: IntersectionObserverCallback;

  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.callback = callback;
    this.root = options?.root ?? null;
  }

  observe(node: Element): void {
    observations.push({
      node,
      root: this.root,
      notify: () => {
        this.callback(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver,
        );
      },
    });
  }

  unobserve(): void {}

  disconnect(): void {}
}

Object.defineProperty(globalThis, "IntersectionObserver", {
  configurable: true,
  writable: true,
  value: RecordingIntersectionObserver,
});

const scopes: ModuleStubScope[] = [
  stubModule(formFactorModule, () => ({ useFormFactor: () => formFactor })),
  stubModule(whalePositionsModule, () => ({
    useWhalePositionsState: useWhalePositionsStateStub,
  })),
  stubModule(metaModule, () => ({ useHyperliquidMeta: useHyperliquidMetaStub })),
];

const { WhalesPage } = await import("@/pages/whales");
const { useWhalePositionsTable } =
  await import("@/features/whales/hooks/use-whale-positions-table");

function LocationProbe(): ReactElement {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname}
      {location.search}
    </output>
  );
}

function renderPage(entries: string[] = ["/whales"]): View {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderDom(
    <QueryClientProvider client={client}>
      <PanelActionsContext.Provider value={panelActions}>
        <MemoryRouter initialEntries={entries}>
          <Routes>
            <Route path="/whales" element={<WhalesPage />} />
            <Route path="/whales/:address" element={<div data-testid="whale-detail-route" />} />
          </Routes>
          <LocationProbe />
        </MemoryRouter>
      </PanelActionsContext.Provider>
    </QueryClientProvider>,
  );
}

function trackedPosition(
  overrides: Partial<WhalePosition>,
  reads: { count: number },
): WhalePosition {
  const row = position(overrides);
  const markPrice = row.markPrice;
  Object.defineProperty(row, "markPrice", {
    enumerable: false,
    get() {
      reads.count += 1;
      return markPrice;
    },
  });
  return row;
}

function cards(view: View): HTMLElement[] {
  return [...view.container.querySelectorAll<HTMLElement>("[data-mobile-whale-card]")];
}

function coins(view: View): (string | undefined)[] {
  return cards(view).map((card) => card.dataset.coin);
}

beforeEach(() => {
  formFactor = "compact";
  whaleState = { status: "ready", data: [...ROWS], stale: false };
  hasNextPage = false;
  isFetchingNextPage = false;
  refetch = mock((): Promise<void> => Promise.resolve());
  fetchNextPage = mock((): Promise<void> => Promise.resolve());
  stateCalls.length = 0;
  panelCalls = [];
});

afterEach(() => {
  cleanup();
  observations.length = 0;
});

afterAll(() => {
  for (const scope of scopes) scope.restore();
  if (priorIntersectionObserver === undefined) {
    Reflect.deleteProperty(globalThis, "IntersectionObserver");
  } else {
    Object.defineProperty(globalThis, "IntersectionObserver", {
      configurable: true,
      writable: true,
      value: priorIntersectionObserver,
    });
  }
});

describe("compact whales screen", () => {
  test("renders whale cards from the shared positions hook", () => {
    const view = renderPage();

    expect(view.container.querySelectorAll("table").length).toBe(0);
    expect(coins(view)).toEqual(["BTC", "ETH"]);
    expect(stateCalls.length).toBeGreaterThan(0);
    expect(view.getByRole("button", { name: "Open BTC market panel" })).not.toBeNull();

    const text = view.container.textContent ?? "";
    expect(text).toContain("Long");
    expect(text).toContain("Short");
    expect(text).toContain("$120K");
    expect(text).toContain("+$4,000.00");
    expect(text).toContain("-5.00%");
  });

  test("keeps the filters in the scrolling flow without a duplicate inner heading", () => {
    const view = renderPage();
    const list = view.container.querySelector("[data-mobile-whale-list]");
    const filters = view.container.querySelector("[data-mobile-whale-filters]");

    expect(view.getByRole("heading", { level: 1, name: "Whales" })).not.toBeNull();
    expect(list).not.toBeNull();
    expect(filters).not.toBeNull();
    expect(list?.contains(filters)).toBe(true);
    expect(view.queryByRole("heading", { name: "Whale positions" })).toBeNull();
  });

  test("filters cards through the shared filter state", () => {
    const view = renderPage();

    fireEvent.click(view.getByRole("radio", { name: "Short" }));

    expect(coins(view)).toEqual(["ETH"]);
    expect(stateCalls.at(-1)?.query.side).toBe("sell");
    expect(stateCalls.at(-1)?.hasActiveFilters).toBe(true);

    fireEvent.click(view.getByRole("radio", { name: "All" }));
    fireEvent.click(view.getByRole("radio", { name: "Funding" }));

    expect(coins(view)).toEqual(["ETH", "BTC"]);
    expect(stateCalls.at(-1)?.query.sort).toBe("funding");
  });

  test("reuses derived rows while sort and filter inputs are unchanged", () => {
    const { result, rerender } = renderHook(() => useWhalePositionsTable());
    const firstRows = result.current.rows;
    expect(firstRows.map((row) => row.coin)).toEqual(["BTC", "ETH"]);

    rerender();
    expect(result.current.rows).toBe(firstRows);

    act(() => result.current.onFiltersChange({ side: "all" }));
    expect(result.current.rows).toBe(firstRows);

    act(() => result.current.onFiltersChange({ side: "sell" }));
    expect(result.current.rows).not.toBe(firstRows);
    expect(result.current.rows.map((row) => row.coin)).toEqual(["ETH"]);
  });

  test("reuses unchanged cards and re-ranks reordered rows without redrawing them", () => {
    const btcReads = { count: 0 };
    const ethReads = { count: 0 };
    const btc = trackedPosition(
      {
        userAddress: LONG_WHALE,
        coin: "BTC",
        notionalUsd: 120_000,
        entryTime: "2026-01-01T00:00:00.000Z",
      },
      btcReads,
    );
    const eth = trackedPosition(
      {
        userAddress: SHORT_WHALE,
        coin: "ETH",
        notionalUsd: 80_000,
        entryTime: "2026-01-02T00:00:00.000Z",
      },
      ethReads,
    );
    const view = renderDom(
      <MobileWhalePositionList rows={[btc, eth]} onSelectWallet={() => {}} onOpenCoin={() => {}} />,
    );
    btcReads.count = 0;
    ethReads.count = 0;

    view.rerender(
      <MobileWhalePositionList rows={[btc, eth]} onSelectWallet={() => {}} onOpenCoin={() => {}} />,
    );
    expect(btcReads.count).toBe(0);
    expect(ethReads.count).toBe(0);

    view.rerender(
      <MobileWhalePositionList rows={[eth, btc]} onSelectWallet={() => {}} onOpenCoin={() => {}} />,
    );
    expect(coins(view)).toEqual(["ETH", "BTC"]);
    expect(cards(view)[0]?.textContent).toContain("#1");
    expect(cards(view)[1]?.textContent).toContain("#2");
    expect(btcReads.count).toBe(0);
    expect(ethReads.count).toBe(0);

    const updatedBtcReads = { count: 0 };
    const updatedBtc = trackedPosition(
      {
        userAddress: LONG_WHALE,
        coin: "BTC",
        notionalUsd: 130_000,
        entryTime: "2026-01-01T00:00:00.000Z",
      },
      updatedBtcReads,
    );
    view.rerender(
      <MobileWhalePositionList
        rows={[updatedBtc, eth]}
        onSelectWallet={() => {}}
        onOpenCoin={() => {}}
      />,
    );
    expect(updatedBtcReads.count).toBeGreaterThan(0);
    expect(ethReads.count).toBe(0);
    expect(view.container.textContent).toContain("$130K");
  });

  test("opens the whale detail route from a card tap", () => {
    const view = renderPage();

    fireEvent.click(view.getByRole("button", { name: `Open BTC position for ${LONG_WHALE}` }));

    expect(view.getByTestId("whale-detail-route")).not.toBeNull();
    expect(view.getByTestId("location").textContent).toBe(`/whales/${LONG_WHALE}`);
  });

  test("opens the shared coin panel from a card", () => {
    const view = renderPage();

    fireEvent.click(view.getByRole("button", { name: "Open BTC market panel" }));

    expect(panelCalls).toEqual([["coin", "BTC"]]);
    expect(view.getByTestId("location").textContent).toBe("/whales");
  });

  test("loads the next page when the sentinel intersects the list", () => {
    hasNextPage = true;
    const view = renderPage();
    const list = view.container.querySelector("[data-mobile-whale-list]");
    const sentinel = observations.find((observation) => observation.root === list);

    expect(list).not.toBeNull();
    expect(sentinel).toBeDefined();

    act(() => {
      sentinel?.notify();
    });

    expect(fetchNextPage).toHaveBeenCalledTimes(1);
  });

  test("shows the last-page state without fetching again", () => {
    const view = renderPage();
    const list = view.container.querySelector("[data-mobile-whale-list]");
    const sentinel = observations.find((observation) => observation.root === list);

    act(() => {
      sentinel?.notify();
    });

    expect(fetchNextPage).not.toHaveBeenCalled();
    expect(view.container.textContent).toContain("All positions loaded");
  });

  test("loading renders card skeletons with label/value meta rows", () => {
    whaleState = { status: "loading" };
    const view = renderPage();

    expect(view.getByText("Loading whale positions").tagName).toBe("OUTPUT");
    const region = view.container.querySelector('[aria-label="Whale positions"]');
    const cards = [...(region?.querySelectorAll<HTMLElement>('[data-role="card"]') ?? [])];
    expect(cards).toHaveLength(4);
    for (const card of cards) {
      expect(card.className).toContain("p-2");
      const rows = [...card.querySelectorAll<HTMLElement>("dl > div")];
      expect(rows).toHaveLength(7);
      expect(rows[0]?.children).toHaveLength(2);
    }
  });

  test("renders the shared empty and error states", () => {
    whaleState = { status: "empty", reason: "first-use" };
    const emptyView = renderPage();
    expect(emptyView.getByText("No whale positions")).not.toBeNull();
    cleanup();

    whaleState = { status: "error", error: new Error("boom") };
    const errorView = renderPage();
    expect(errorView.getByText("Unable to load whale positions")).not.toBeNull();
    fireEvent.click(errorView.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe("expanded whales branch", () => {
  test("keeps the desktop table and never mounts the mobile card list", () => {
    formFactor = "expanded";
    const view = renderPage();

    expect(view.container.querySelectorAll("table").length).toBe(1);
    expect(view.getByText("Entry Price")).not.toBeNull();
    expect(view.container.querySelector("[data-mobile-whales]")).toBeNull();
    expect(cards(view)).toHaveLength(0);
    expect(stateCalls.length).toBeGreaterThan(0);
  });
});
