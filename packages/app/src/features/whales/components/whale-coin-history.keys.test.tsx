/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterAll, afterEach, beforeAll, describe, expect, spyOn, test } from "bun:test";
import type { HistoricalOrderEntry, UserFill } from "@0xsignal/shared";

import { act } from "@testing-library/react";

import { cleanup, fireEvent, renderDom } from "../../../../test/render";
import { stubModule } from "../../../../test/isolate";

import * as portfolioDataModule from "@/features/portfolio/hooks/use-portfolio-data";

const WHALE = "0x0000000000000000000000000000000000000002";
const OTHER_WHALE = "0x0000000000000000000000000000000000000003";
const COIN = "kPEPE";
const OID = 622_717_223_592;
const STATUS_TIME = 1_796_269_380_461;
const PAGE_SIZE = 20;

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
  coin: string,
  statusTimestamp: number,
  sz = "1",
  limitPx = "0.000010",
): HistoricalOrderEntry {
  return {
    order: { coin, side: "B", sz, limitPx, oid, timestamp: 1_700_000_000_000 },
    status: "canceled",
    statusTimestamp,
  };
}

const duplicateOrder = (sz = "1", limitPx = "0.000010"): HistoricalOrderEntry =>
  orderAt(OID, COIN, STATUS_TIME, sz, limitPx);

function fillAt(tid: number, coin: string, time: number): UserFill {
  return {
    coin,
    side: "B",
    dir: "Open Long",
    sz: "1",
    px: "0.00001",
    fee: "0",
    hash: `0x${tid}`,
    oid: OID,
    tid,
    time,
    closedPnl: "0",
  };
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

const { WhaleCoinHistory } = await import("./whale-coin-history");
const { HistoryOrderTable } = await import("@/features/trade/components/order-history-table");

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

const bodyRows = (panel: HTMLElement): HTMLElement[] => [
  ...panel.querySelectorAll<HTMLElement>('[data-slot="table-body"] [data-slot="table-row"]'),
];

const expectFlexColumnPanel = (panel: HTMLElement): void => {
  const classes = panel.className.split(/\s+/);
  expect(classes).toContain("flex");
  expect(classes).toContain("flex-col");
  expect(classes).toContain("min-h-0");
};

const latestObservation = (node: Element | null): Observation | undefined => {
  for (let index = observations.length - 1; index >= 0; index -= 1) {
    const candidate = observations[index];
    if (candidate?.node === node) return candidate;
  }
  return undefined;
};

const expectSentinelFooter = (panel: HTMLElement): void => {
  const scrollport = scrollportIn(panel);
  const classes = scrollport.className.split(/\s+/);
  expect(classes).toContain("flex-1");
  expect(classes).toContain("min-h-0");
  expect(classes).toContain("overflow-auto");

  const sentinel = scrollport.lastElementChild;
  expect(sentinel?.getAttribute("aria-hidden")).toBe("true");
  expect(sentinel?.parentElement).toBe(scrollport);
  expect(latestObservation(sentinel)?.root).toBe(scrollport);
};

const loadNextWindow = (panel: HTMLElement): void => {
  const sentinel = scrollportIn(panel).lastElementChild;
  const observation = latestObservation(sentinel);
  if (observation === undefined) throw new Error("sentinel is not observed");

  act(() => {
    observation.notify();
  });
};

const keyWarnings = (messages: string[]): string[] =>
  messages.filter(
    (message) => message.includes("same key") || message.includes("Keys should be unique"),
  );

const captureConsoleErrors = (): { messages: string[]; restore: () => void } => {
  const messages: string[] = [];
  const spy = spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    messages.push(args.map(String).join(" "));
  });
  return { messages, restore: () => spy.mockRestore() };
};

describe("WhaleCoinHistory canonical rows and keys", () => {
  test("collapses identical duplicates, suffixes differing payloads, and filters kPEPE", () => {
    ordersData = [
      duplicateOrder(),
      duplicateOrder(),
      duplicateOrder("2", "0.000011"),
      orderAt(900, "BTC", STATUS_TIME + 1),
      orderAt(901, " kPEPE ", STATUS_TIME + 2),
    ];
    fillsData = [];

    const capture = captureConsoleErrors();
    try {
      const view = renderDom(<WhaleCoinHistory coin=" kPEPE " readOnlyAddress={WHALE} />);
      const panel = activePanel(view.container);
      const rows = bodyRows(panel);

      expect(rows).toHaveLength(3);
      expect(rows[0]?.textContent).toContain("kPEPE");
      expect(rows[1]?.textContent).toContain("2.00");
      expect(panel.textContent).not.toContain("BTC");
      expect(panel.textContent).not.toContain("KPEPE");
      expect(keyWarnings(capture.messages)).toEqual([]);
    } finally {
      capture.restore();
    }
  });

  test("the empty state keeps the canonical kPEPE spelling", () => {
    ordersData = [orderAt(900, "BTC", STATUS_TIME)];
    fillsData = [];

    const view = renderDom(<WhaleCoinHistory coin=" kPEPE " readOnlyAddress={WHALE} />);

    expect(view.container.textContent).toContain("No orders for kPEPE");
    expect(view.container.textContent).not.toContain("No orders for KPEPE");
  });

  test("HistoryOrderTable alone gives differing payloads unique keys and collapses copies", () => {
    const capture = captureConsoleErrors();
    try {
      const view = renderDom(
        <HistoryOrderTable
          histOrders={[duplicateOrder(), duplicateOrder(), duplicateOrder("2", "0.000011")]}
          isHistLoading={false}
        />,
      );
      const rows = [
        ...view.container.querySelectorAll<HTMLElement>(
          '[data-slot="table-body"] [data-slot="table-row"]',
        ),
      ];

      expect(rows).toHaveLength(2);
      expect(rows[1]?.textContent).toContain("2.00");
      expect(keyWarnings(capture.messages)).toEqual([]);
    } finally {
      capture.restore();
    }
  });

  test("keeps the flex scroll chain and the observed footer with no pagination", () => {
    ordersData = Array.from({ length: 21 }, (_, index) =>
      orderAt(7_000 + index, COIN, 1_700_000_000_000 + index),
    );
    fillsData = Array.from({ length: 21 }, (_, index) =>
      fillAt(8_000 + index, COIN, 1_700_000_000_000 + index),
    );

    const view = renderDom(<WhaleCoinHistory coin={COIN} readOnlyAddress={WHALE} />);

    expect(view.container.querySelector('[aria-label="Rows per page"]')).toBeNull();
    expect(view.container.querySelector('[aria-label="Previous page"]')).toBeNull();

    const ordersPanel = activePanel(view.container);
    expectFlexColumnPanel(ordersPanel);
    expectSentinelFooter(ordersPanel);
    expect(bodyRows(ordersPanel)).toHaveLength(PAGE_SIZE);

    fireEvent.click(tabNamed(view.container, "Fills"));

    const fillsPanel = activePanel(view.container);
    expectFlexColumnPanel(fillsPanel);
    expectSentinelFooter(fillsPanel);
    expect(fillsPanel.textContent).toContain("Fee");
  });

  test("resets the visible window when the coin or address changes", () => {
    ordersData = [
      ...Array.from({ length: 25 }, (_, index) =>
        orderAt(7_000 + index, COIN, 1_700_000_000_000 + index),
      ),
      ...Array.from({ length: 25 }, (_, index) =>
        orderAt(8_000 + index, "BTC", 1_700_000_000_000 + index),
      ),
    ];
    fillsData = [];

    const view = renderDom(<WhaleCoinHistory coin={COIN} readOnlyAddress={WHALE} />);
    const pepePanel = activePanel(view.container);
    expect(bodyRows(pepePanel)).toHaveLength(PAGE_SIZE);
    expect(tabNamed(view.container, "Orders").textContent).toContain("(25)");

    loadNextWindow(pepePanel);
    expect(bodyRows(activePanel(view.container))).toHaveLength(25);

    view.rerender(<WhaleCoinHistory coin="BTC" readOnlyAddress={WHALE} />);
    const btcPanel = activePanel(view.container);
    expect(bodyRows(btcPanel)).toHaveLength(PAGE_SIZE);

    loadNextWindow(btcPanel);
    expect(bodyRows(activePanel(view.container))).toHaveLength(25);

    view.rerender(<WhaleCoinHistory coin="BTC" readOnlyAddress={OTHER_WHALE} />);
    expect(bodyRows(activePanel(view.container))).toHaveLength(PAGE_SIZE);
  });
});
