/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import type { HistoricalOrderEntry, UserFill } from "@0xsignal/shared";

import { act } from "@testing-library/react";

import { cleanup, fireEvent, renderDom } from "../../../../test/render";
import { stubModule } from "../../../../test/isolate";

import * as portfolioDataModule from "@/features/portfolio/hooks/use-portfolio-data";

const WHALE = "0x0000000000000000000000000000000000000002";
const COIN = "BTC";
const PAGE_SIZE = 20;
const T0 = 1_700_000_000_000;

let ordersData: HistoricalOrderEntry[] = [];
let fillsData: UserFill[] = [];

const settled = <T,>(data: T) => ({
  data,
  isLoading: false,
  isError: false,
  refetch: async () => undefined,
});

let portfolioData: ReturnType<typeof stubModule>;

beforeAll(() => {
  portfolioData = stubModule(portfolioDataModule, () => ({
    useWhaleHistoricalOrders: () => settled(ordersData),
    useWhaleFills: () => settled(fillsData),
  }));
});

function orderAt(
  oid: number,
  statusTimestamp: number,
  side: "A" | "B",
  limitPx: string,
): HistoricalOrderEntry {
  return {
    order: { coin: COIN, side, sz: "0.1", limitPx, oid, timestamp: T0 },
    status: "canceled",
    statusTimestamp,
  };
}

const shortOrders = [orderAt(1_001, T0 + 1, "A", "200"), orderAt(1_002, T0 + 2, "A", "201")];
const longOrders = [orderAt(2_001, T0 + 3, "B", "100"), orderAt(2_002, T0 + 4, "B", "101")];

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

const { WhaleCoinHistory } = await import("./whale-coin-history");

afterEach(() => {
  cleanup();
  observations.length = 0;
});

afterAll(() => {
  if (priorIntersectionObserver === undefined) {
    Reflect.deleteProperty(globalThis, "IntersectionObserver");
  } else {
    Object.defineProperty(globalThis, "IntersectionObserver", {
      configurable: true,
      writable: true,
      value: priorIntersectionObserver,
    });
  }
  portfolioData.restore();
});

const activePanel = (container: HTMLElement): HTMLElement => {
  const panels = [...container.querySelectorAll<HTMLElement>('[data-slot="tabs-content"]')];
  const panel = panels.find(
    (candidate) => !candidate.hasAttribute("hidden") && !candidate.hasAttribute("inert"),
  );
  if (panel === undefined) throw new Error("no active history panel");
  return panel;
};

const tabNamed = (container: HTMLElement, label: string): HTMLElement => {
  const tab = [...container.querySelectorAll<HTMLElement>('[data-slot="tabs-trigger"]')].find(
    (candidate) => candidate.textContent?.startsWith(label) === true,
  );
  if (tab === undefined) throw new Error(`missing ${label} tab`);
  return tab;
};

const allOrdersToggle = (container: HTMLElement): HTMLElement => {
  const toggle = [...container.querySelectorAll<HTMLElement>('[data-slot="toggle"]')].find(
    (candidate) => candidate.textContent === "All orders",
  );
  if (toggle === undefined) throw new Error("missing All orders toggle");
  return toggle;
};

const scrollportIn = (panel: HTMLElement): HTMLElement => {
  const scrollport = panel.querySelector<HTMLElement>('[data-slot="table-container"]');
  if (scrollport === null) throw new Error("panel is missing its table scrollport");
  return scrollport;
};

const bodyRows = (panel: HTMLElement): HTMLElement[] => [
  ...panel.querySelectorAll<HTMLElement>('[data-slot="table-body"] [data-slot="table-row"]'),
];

const latestObservation = (node: Element | null): Observation | undefined => {
  for (let index = observations.length - 1; index >= 0; index -= 1) {
    const candidate = observations[index];
    if (candidate?.node === node) return candidate;
  }
  return undefined;
};

const loadNextWindow = (panel: HTMLElement): void => {
  const sentinel = scrollportIn(panel).lastElementChild;
  const observation = latestObservation(sentinel);
  if (observation === undefined) throw new Error("sentinel is not observed");

  act(() => {
    observation.notify();
  });
};

const rowDirections = (panel: HTMLElement): string[] =>
  bodyRows(panel).map((row) => (row.textContent?.includes("Short") === true ? "Short" : "Long"));

describe("WhaleCoinHistory current-side focus", () => {
  test("a short current side keeps only short orders and counts them", () => {
    ordersData = [shortOrders[0]!, shortOrders[0]!, shortOrders[1]!, ...longOrders];
    fillsData = [];

    const view = renderDom(
      <WhaleCoinHistory coin={COIN} readOnlyAddress={WHALE} currentSide="short" />,
    );
    const panel = activePanel(view.container);

    expect(rowDirections(panel)).toEqual(["Short", "Short"]);
    expect(tabNamed(view.container, "Orders").textContent).toContain("(2)");
    expect(view.container.textContent).toContain("Orders building the current Short position");
    expect(allOrdersToggle(view.container).getAttribute("aria-pressed")).toBe("false");
  });

  test("All orders restores the full deduped history", () => {
    ordersData = [shortOrders[0]!, shortOrders[0]!, shortOrders[1]!, ...longOrders];
    fillsData = [];

    const view = renderDom(
      <WhaleCoinHistory coin={COIN} readOnlyAddress={WHALE} currentSide="short" />,
    );
    fireEvent.click(allOrdersToggle(view.container));

    const panel = activePanel(view.container);

    expect(rowDirections(panel).toSorted()).toEqual(["Long", "Long", "Short", "Short"]);
    expect(tabNamed(view.container, "Orders").textContent).toContain("(4)");
    expect(view.container.textContent).toContain("Showing all orders");
    expect(view.container.textContent).not.toContain("Orders building");
    expect(allOrdersToggle(view.container).getAttribute("aria-pressed")).toBe("true");
  });

  test("a long current side keeps only long orders and counts them", () => {
    ordersData = [...shortOrders, ...longOrders];
    fillsData = [];

    const view = renderDom(
      <WhaleCoinHistory coin={COIN} readOnlyAddress={WHALE} currentSide="long" />,
    );
    const panel = activePanel(view.container);

    expect(rowDirections(panel)).toEqual(["Long", "Long"]);
    expect(tabNamed(view.container, "Orders").textContent).toContain("(2)");
    expect(view.container.textContent).toContain("Orders building the current Long position");
  });

  test("no current side shows every order with no side toggle or caption", () => {
    ordersData = [...shortOrders, ...longOrders];
    fillsData = [];

    const view = renderDom(<WhaleCoinHistory coin={COIN} readOnlyAddress={WHALE} />);

    expect(rowDirections(activePanel(view.container)).toSorted()).toEqual([
      "Long",
      "Long",
      "Short",
      "Short",
    ]);
    expect(view.container.textContent).not.toContain("Orders building");
    expect(view.container.textContent).not.toContain("Showing all orders");
    expect(view.container.querySelector('[data-slot="toggle"]')).toBeNull();
  });

  test("focused orders keep dedupe, the paged window, and the observed footer", () => {
    const shorts = Array.from({ length: 25 }, (_, index) =>
      orderAt(3_000 + index, T0 + 10 + index, "A", "200"),
    );
    ordersData = [shorts[0]!, ...shorts, ...longOrders];
    fillsData = [];

    const view = renderDom(
      <WhaleCoinHistory coin={COIN} readOnlyAddress={WHALE} currentSide="short" />,
    );
    const panel = activePanel(view.container);
    const scrollport = scrollportIn(panel);
    const sentinel = scrollport.lastElementChild;

    expect(bodyRows(panel)).toHaveLength(PAGE_SIZE);
    expect(sentinel?.getAttribute("aria-hidden")).toBe("true");
    expect(latestObservation(sentinel)?.root).toBe(scrollport);
    expect(tabNamed(view.container, "Orders").textContent).toContain("(25)");

    loadNextWindow(panel);

    expect(bodyRows(activePanel(view.container))).toHaveLength(25);
  });
});
