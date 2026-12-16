/// <reference types="bun-types" />
import "../../../../test/setup";

import { afterEach, describe, expect, test } from "bun:test";
import { within } from "@testing-library/react";
import type { UserFill } from "@0xsignal/shared";

import {
  formatCompactUsd,
  formatPrice,
  formatSize,
  formatTableTime,
} from "@/core/utils/formatters";

import { cleanup, fireEvent, renderDom } from "../../../../test/render";

import { MobileTradeHistoryList, type MobileTradeHistoryPager } from "./mobile-trade-history-list";

const FIRST_TIME = Date.UTC(2026, 0, 2, 13, 45, 7);

const fills: UserFill[] = [
  {
    coin: "BTC",
    side: "B",
    dir: "Open Long",
    sz: "0.5",
    px: "62000",
    fee: "1.5",
    hash: "0xaa",
    oid: 1,
    tid: 1,
    time: FIRST_TIME,
    closedPnl: "12.5",
  },
  {
    coin: "ETH",
    side: "A",
    dir: "Close Short",
    sz: "2",
    px: "3000",
    fee: "0.75",
    hash: "0xbb",
    oid: 2,
    tid: 2,
    time: FIRST_TIME + 1_000,
    closedPnl: "-4.25",
  },
];

const noop = (): void => undefined;

const pager = (overrides: Partial<MobileTradeHistoryPager> = {}): MobileTradeHistoryPager => ({
  currentPage: 1,
  totalPages: 1,
  totalItems: fills.length,
  pageSize: 20,
  onPageChange: noop,
  onPageSizeChange: noop,
  ...overrides,
});

const rowAt = (container: HTMLElement, index: number): HTMLElement => {
  const row = container.querySelectorAll<HTMLElement>("[data-mobile-trade-history-row]")[index];
  if (row === undefined) throw new Error(`missing trade history row ${index}`);
  return row;
};

afterEach(cleanup);

describe("MobileTradeHistoryList", () => {
  test("leads with coin, direction, time and the closed PNL on one flat card", () => {
    const view = renderDom(
      <MobileTradeHistoryList fills={fills} isLoading={false} pager={pager()} />,
    );
    const container = view.container as HTMLElement;
    const open = rowAt(container, 0);
    const close = rowAt(container, 1);

    expect(open.textContent).toContain("BTC");
    expect(open.textContent).toContain(formatTableTime(FIRST_TIME));
    expect(within(open).getByText("Open Long").className).toContain("text-trade-up");

    expect(within(close).getByText("Close Short").className).toContain("text-trade-down");

    expect(within(open).getByText("Size")).not.toBeNull();
    expect(within(open).getByText(formatSize(0.5)).className).toContain("font-medium");

    const gain = within(open).getByText(formatCompactUsd(12.5));
    expect(gain.className).toContain("text-gain");
    const loss = within(close).getByText(formatCompactUsd(-4.25));
    expect(loss.textContent).toContain("-");
    expect(loss.className).toContain("text-loss");
  });

  test("demotes price, trade value and fee below the essentials", () => {
    const view = renderDom(
      <MobileTradeHistoryList fills={fills} isLoading={false} pager={pager()} />,
    );
    const open = rowAt(view.container as HTMLElement, 0);

    const demoted: ReadonlyArray<readonly [string, string]> = [
      ["Price", formatPrice(62000)],
      ["Trade Value", formatCompactUsd(0.5 * 62000)],
      ["Fee", formatCompactUsd(1.5)],
    ];
    for (const [label, value] of demoted) {
      expect(within(open).getByText(label)).not.toBeNull();
      expect(within(open).getByText(value).className).toContain("text-muted-foreground");
    }

    expect(within(open).getByText(formatSize(0.5)).className).not.toContain(
      "text-muted-foreground",
    );
  });

  test("loading mirrors two cards with 2 primary and 3 secondary field rows", () => {
    const view = renderDom(<MobileTradeHistoryList fills={undefined} isLoading pager={pager()} />);
    const container = view.container as HTMLElement;

    expect(container.querySelector('output[aria-busy="true"]')?.textContent).toContain(
      "Loading trade history",
    );
    expect(view.queryByText(/no trades yet/i)).toBeNull();
    expect(container.querySelector('output[aria-busy="true"]')?.parentElement?.className).toContain(
      "min-h-[max(var(--panel-state-min-h),80dvh)]",
    );
    const cards = [...container.querySelectorAll<HTMLElement>("article")];
    expect(cards).toHaveLength(2);
    for (const card of cards) {
      expect(card.getAttribute("aria-hidden")).toBe("true");
      expect(card.className).toContain("py-2.5");
      const groups = [...card.querySelectorAll<HTMLElement>(":scope > div")];
      expect(groups).toHaveLength(2);
      expect(groups[0]?.children.length).toBe(2);
      expect(groups[1]?.children.length).toBe(3);
    }
  });

  test("keeps the empty state and still renders the pager", () => {
    const view = renderDom(
      <MobileTradeHistoryList fills={[]} isLoading={false} pager={pager({ totalItems: 0 })} />,
    );

    expect(view.getByText(/no trades yet/i)).not.toBeNull();
    expect(view.container.querySelectorAll("[data-mobile-trade-history-row]").length).toBe(0);
    expect(view.getByRole("button", { name: "Previous page" })).not.toBeNull();
  });

  test("renders the desktop pager and keeps it live", () => {
    const requested: number[] = [];
    const view = renderDom(
      <MobileTradeHistoryList
        fills={fills}
        isLoading={false}
        pager={pager({
          totalPages: 3,
          totalItems: 45,
          onPageChange: (page) => {
            requested.push(page);
          },
        })}
      />,
    );

    expect(view.container.textContent).toContain("1–20 of 45");
    expect(view.container.querySelector('[aria-label="Rows per page"]')).not.toBeNull();

    fireEvent.click(view.getByRole("button", { name: "Next page" }));
    expect(requested).toEqual([2]);
  });

  test("stays one 360px column: no table, no horizontal scroll, no card surface", () => {
    const view = renderDom(
      <MobileTradeHistoryList fills={fills} isLoading={false} pager={pager()} />,
    );
    const container = view.container as HTMLElement;
    const list = container.querySelector<HTMLElement>("[data-mobile-trade-history]");

    expect(list).not.toBeNull();
    expect(list!.className).toContain("min-w-0");
    expect(list!.className).not.toContain("overflow");
    expect(container.querySelector("table")).toBeNull();
    expect(container.querySelector('[data-role="card"]')).toBeNull();
    expect(container.querySelector("[data-surface]")).toBeNull();
    expect(container.querySelector("[data-glass]")).toBeNull();

    const scrollers = [...container.querySelectorAll<HTMLElement>("*")].filter((node) =>
      /overflow-x|table-cull/.test(node.getAttribute("class") ?? ""),
    );
    expect(scrollers).toEqual([]);
  });
});
