/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import type { HistoricalOrderEntry, UserFill } from "@0xsignal/shared";

import { cleanup, fireEvent, renderDom } from "../../../../test/render";
import { stubModule } from "../../../../test/isolate";

import * as portfolioDataModule from "@/features/portfolio/hooks/use-portfolio-data";

const COIN = "BTC";
const WHALE = "0x0000000000000000000000000000000000000002";
const ROW_COUNT = 21;

const orders: HistoricalOrderEntry[] = Array.from({ length: ROW_COUNT }, (_, index) => ({
  order: {
    coin: COIN,
    side: "B",
    sz: "0.1",
    limitPx: "62000",
    oid: 5000 + index,
    timestamp: 1_700_000_000_000,
  },
  status: "filled",
  statusTimestamp: 1_700_000_000_000 + index,
}));

const fills: UserFill[] = Array.from({ length: ROW_COUNT }, (_, index) => ({
  coin: COIN,
  side: "B",
  dir: "Open Long",
  sz: "0.1",
  px: "62000",
  fee: "1.24",
  hash: `0xhash${index}`,
  oid: 6000 + index,
  tid: 7000 + index,
  time: 1_700_000_000_000 + index,
  closedPnl: "0",
}));

interface Observation {
  node: Element;
  root: Element | Document | null;
}

const observations: Observation[] = [];
const priorIntersectionObserver = Reflect.get(globalThis, "IntersectionObserver");

class RecordingIntersectionObserver {
  readonly root: Element | Document | null;

  constructor(_callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.root = options?.root ?? null;
  }

  observe(node: Element): void {
    observations.push({ node, root: this.root });
  }

  unobserve(): void {}

  disconnect(): void {}
}

Object.defineProperty(globalThis, "IntersectionObserver", {
  configurable: true,
  writable: true,
  value: RecordingIntersectionObserver,
});

const settled = <T,>(data: T) => ({
  data,
  isLoading: false,
  isError: false,
  refetch: async () => undefined,
});

let portfolioData: ReturnType<typeof stubModule>;

beforeAll(() => {
  portfolioData = stubModule(portfolioDataModule, () => ({
    useWhaleHistoricalOrders: () => settled(orders),
    useWhaleFills: () => settled(fills),
  }));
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

const scrollportIn = (panel: HTMLElement): HTMLElement => {
  const scrollport = panel.querySelector<HTMLElement>('[data-slot="table-container"]');
  if (scrollport === null) throw new Error("panel is missing its table scrollport");
  return scrollport;
};

const expectFlexColumnPanel = (panel: HTMLElement): void => {
  const classes = panel.className.split(/\s+/);
  expect(classes).toContain("flex");
  expect(classes).toContain("flex-col");
  expect(classes).toContain("min-h-0");
  expect(panel.className).not.toContain("data-active:");
};

const expectScrollChain = (panel: HTMLElement): void => {
  const scrollport = scrollportIn(panel);
  const classes = scrollport.className.split(/\s+/);
  expect(classes).toContain("flex-1");
  expect(classes).toContain("min-h-0");
  expect(classes).toContain("overflow-auto");

  const sentinel = scrollport.lastElementChild;
  expect(sentinel?.getAttribute("aria-hidden")).toBe("true");
  expect(sentinel?.parentElement).toBe(scrollport);

  const observation = observations.find((candidate) => candidate.node === sentinel);
  expect(observation).toBeDefined();
  expect(observation?.root).toBe(scrollport);
};

describe("WhaleCoinHistory scroll chain", () => {
  test("both panels size the table as a vertical scrollport with the sentinel as its footer", () => {
    const view = renderDom(<WhaleCoinHistory coin={COIN} readOnlyAddress={WHALE} />);

    const ordersPanel = activePanel(view.container);
    expectFlexColumnPanel(ordersPanel);
    expectScrollChain(ordersPanel);

    fireEvent.click(tabNamed(view.container, "Fills"));

    const fillsPanel = activePanel(view.container);
    expectFlexColumnPanel(fillsPanel);
    expectScrollChain(fillsPanel);
    expect(fillsPanel.textContent).toContain("Fee");
  });
});
