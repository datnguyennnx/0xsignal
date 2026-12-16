/// <reference types="bun-types" />
import "../../../../test/setup";

import { afterEach, describe, expect, mock, test } from "bun:test";
import { within } from "@testing-library/react";

import { cleanup, fireEvent, renderDom } from "../../../../test/render";

import {
  MobileBalancesList,
  type MobileBalancesListProps,
} from "@/features/trade/mobile/mobile-balances-list";

const noop = (): void => undefined;

const balances = (): MobileBalancesListProps => ({
  isChLoading: false,
  isChError: false,
  onRetry: noop,
  marginSummary: {
    accountValue: "9000",
    totalNtlPos: "18000",
    totalRawUsd: "9000",
    totalMarginUsed: "4500",
  },
  positions: [
    {
      position: {
        coin: "ETH",
        szi: "-2",
        positionValue: "4000",
        unrealizedPnl: "200",
        returnOnEquity: "0.05",
        entryPx: "2100",
        liquidationPx: "2500",
        marginUsed: "800",
      },
    },
  ],
  usdcTotalBalance: 9000,
  usdcAvailableBalance: 8000,
  totalUnrealizedPnl: 1500,
  effectiveAccountTotal: 9500,
  effectiveAvailableBalance: 7250,
});

const renderList = (overrides: Partial<MobileBalancesListProps> = {}) =>
  renderDom(<MobileBalancesList {...balances()} {...overrides} />);

afterEach(cleanup);

describe("MobileBalancesList summaries", () => {
  test("renders the USDC and Account blocks with their distinct balances", () => {
    const view = renderList();

    const usdc = view.getByRole("region", { name: "USDC balances" });
    expect(usdc.textContent).toContain("Total Balance");
    expect(usdc.textContent).toContain("$9,000.00");
    expect(usdc.textContent).toContain("Available Balance");
    expect(usdc.textContent).toContain("$8,000.00");

    const account = view.getByRole("region", { name: "Account balances" });
    expect(account.textContent).toContain("Account Value");
    expect(account.textContent).toContain("Account Total Balance");
    expect(account.textContent).toContain("$9,500.00");
    expect(account.textContent).toContain("Account Available Balance");
    expect(account.textContent).toContain("$7,250.00");

    expect(view.getAllByText("Unrealized PNL").length).toBe(2);
  });

  test("states Total Balance and Available Balance once, as the detail tests expect", () => {
    const view = renderList();

    expect(view.getAllByText("Total Balance").length).toBe(1);
    expect(view.getAllByText("Available Balance").length).toBe(1);
  });
});

describe("MobileBalancesList position cards", () => {
  test("prints Coin, Side, USDC Value and PNL (ROE %) without repeating the summary", () => {
    const view = renderList();

    const cards = view.container.querySelectorAll<HTMLElement>("[data-mobile-balance]");
    expect(cards.length).toBe(1);

    const card = cards[0]!;
    const text = card.textContent ?? "";
    expect(text).toContain("ETH");
    expect(text).toContain("Short");
    expect(text).toContain("USDC Value");
    expect(text).toContain("$4,200.00");
    expect(text).toContain("PNL (ROE %)");
    expect(text).toContain("+$200.00");
    expect(text).toContain("+5.00%");

    expect(within(card).queryByText("Total Balance")).toBeNull();
    expect(within(card).queryByText("Available Balance")).toBeNull();
  });

  test("a flat position shows a placeholder instead of a signed PNL", () => {
    const view = renderList({
      positions: [
        {
          position: {
            coin: "SOL",
            szi: "4",
            positionValue: "800",
            unrealizedPnl: "0",
            returnOnEquity: "0",
            entryPx: "200",
            liquidationPx: null,
            marginUsed: "100",
          },
        },
      ],
    });

    const card = view.container.querySelector<HTMLElement>("[data-mobile-balance]")!;
    expect(card.textContent).toContain("SOL");
    expect(card.textContent).toContain("Long");
    expect(card.textContent).toContain("$800.00");
    expect(card.textContent).toContain("—");
  });
});

describe("MobileBalancesList layout surface", () => {
  test("never nests a card surface, a horizontal scroller or a glass material", () => {
    const view = renderList();

    expect(view.container.querySelector('[data-role="card"]') === null).toBe(true);

    const markup = view.container.innerHTML;
    expect(markup).not.toContain("overflow-x");
    expect(markup).not.toContain("min-w-[");
    expect(markup).not.toContain("backdrop-blur");
  });
});

describe("MobileBalancesList states", () => {
  test("a missing summary keeps the balances empty state", () => {
    const view = renderList({ marginSummary: null });

    expect(view.getByText("No balances for this account")).not.toBeNull();
    expect(view.queryByRole("region", { name: "USDC balances" }) === null).toBe(true);
  });

  test("a failed read offers the retry action", () => {
    const onRetry = mock(() => undefined);
    const view = renderList({ isChError: true, onRetry });

    expect(view.getByText("Couldn't load balances")).not.toBeNull();
    fireEvent.click(view.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  test("a loading read announces itself instead of showing rows", () => {
    const view = renderList({ isChLoading: true });

    const loading = view.getByText("Loading balances");
    expect(view.container.querySelector("[data-mobile-balance]") === null).toBe(true);
    expect(view.queryByText("No balances for this account")).toBeNull();

    const root = loading.parentElement!;
    expect(root.className).toContain("min-h-[max(var(--panel-state-min-h),80dvh)]");
    const sections = [...root.querySelectorAll<HTMLElement>(":scope > div[aria-hidden='true']")];
    expect(sections).toHaveLength(2);
    for (const section of sections) {
      expect(section.firstElementChild?.className).toContain("min-h-(--control-h)");
    }
    expect(sections.map((section) => section.lastElementChild?.children.length)).toEqual([3, 4]);
  });
});
