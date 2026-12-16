/// <reference types="bun-types" />
import "../../../../test/setup";

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { UserFundingEntry } from "@0xsignal/shared";

import { formatTime } from "@/features/trade/utils/shared-table-utils";
import * as portfolioModule from "@/features/portfolio/hooks/use-portfolio-data";
import * as userFundingModule from "@/hooks/use-user-funding";

import { MobileFundingHistoryList } from "./mobile-funding-history-list";

import { stubModule, type ModuleStubScope } from "../../../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../../../test/render";

const WHALE = "0x0000000000000000000000000000000000000002";
const FUNDING_TIME = Date.UTC(2026, 0, 2, 13, 45, 7);

interface EntryOptions {
  readonly coin?: string;
  readonly usdc?: string;
  readonly szi?: string;
  readonly fundingRate?: string;
  readonly hash?: string;
  readonly time?: number;
}

const makeEntry = (index: number, options: EntryOptions = {}): UserFundingEntry => ({
  time: options.time ?? FUNDING_TIME + index * 3_600_000,
  hash: options.hash ?? `0xfunding${index}`,
  delta: {
    type: "funding",
    coin: options.coin ?? "BTC",
    usdc: options.usdc ?? "0.25",
    szi: options.szi ?? "2",
    fundingRate: options.fundingRate ?? "0.00005",
    nSamples: null,
  },
});

let funding: UserFundingEntry[] | undefined;
let isLoading: boolean;
let isError: boolean;
let refetchCalls: number;
let ownCalls: unknown[][];
let whaleCalls: Array<string | undefined>;
let scopes: ModuleStubScope[];

const fundingQuery = () => ({
  data: funding,
  isLoading,
  isError,
  refetch: () => {
    refetchCalls += 1;
    return Promise.resolve();
  },
});

beforeEach(() => {
  funding = [makeEntry(0)];
  isLoading = false;
  isError = false;
  refetchCalls = 0;
  ownCalls = [];
  whaleCalls = [];
  scopes = [
    stubModule(userFundingModule, () => ({
      useUserFunding: (...args: unknown[]) => {
        ownCalls.push(args);
        return fundingQuery();
      },
    })),
    stubModule(portfolioModule, () => ({
      useWhaleFunding: (address?: string) => {
        whaleCalls.push(address);
        return fundingQuery();
      },
    })),
  ];
});

afterEach(() => {
  cleanup();
  for (const scope of scopes) scope.restore();
  scopes = [];
});

describe("MobileFundingHistoryList subscription", () => {
  test("mounts the signed-in funding hook once and never the whale hook", () => {
    const view = renderDom(<MobileFundingHistoryList />);

    expect(view.container.querySelector('[data-funding-state="ready"]')).not.toBeNull();
    expect(ownCalls).toHaveLength(1);
    expect(ownCalls[0]).toEqual([undefined, undefined, true]);
    expect(whaleCalls).toEqual([]);
  });

  test("mounts only the whale funding hook for a read-only address", () => {
    renderDom(<MobileFundingHistoryList readOnlyAddress={WHALE} />);

    expect(ownCalls).toEqual([]);
    expect(whaleCalls).toEqual([WHALE]);
  });
});

describe("MobileFundingHistoryList card", () => {
  test("prints coin, signed payment, time and the secondary fields", () => {
    funding = [makeEntry(0, { coin: "SOL", usdc: "0.25", szi: "2" })];
    const view = renderDom(<MobileFundingHistoryList />);

    const card = view.container.querySelector<HTMLElement>("[data-mobile-funding-entry]");
    expect(card).not.toBeNull();
    expect(card?.textContent).toContain("SOL");
    expect(card?.textContent).toContain(formatTime(FUNDING_TIME));
    expect(card?.textContent).toContain("+$0.25");
    expect(card?.textContent).toContain("2.00");
    expect(card?.textContent).toContain("Long");
    expect(card?.textContent).toContain("+0.0050%");
    expect(view.getByText("+$0.25").className).toContain("text-gain");
  });

  test("inks a negative payment as a loss and flips the position side", () => {
    funding = [makeEntry(0, { usdc: "-0.35", szi: "-2" })];
    const view = renderDom(<MobileFundingHistoryList />);

    const payment = view.getByText("-$0.35");
    expect(payment.className).toContain("text-loss");
    expect(view.container.textContent).toContain("Short");
  });
});

describe("MobileFundingHistoryList states", () => {
  test("keeps pagination visible and names the empty account", () => {
    funding = [];
    const view = renderDom(<MobileFundingHistoryList />);

    expect(view.getByText("No funding payments for this account")).not.toBeNull();
    expect(view.container.querySelector('[data-funding-state="empty"]')).not.toBeNull();
    expect(view.getByRole("button", { name: "Previous page" })).not.toBeNull();
  });

  test("renders skeletons while the first page loads", () => {
    funding = undefined;
    isLoading = true;
    const view = renderDom(<MobileFundingHistoryList />);

    expect(view.container.querySelector('[data-funding-state="loading"]')).not.toBeNull();
    expect(view.container.querySelector('output[aria-busy="true"]')?.textContent).toContain(
      "Loading funding history",
    );
    expect(view.queryByText("No funding payments for this account")).toBeNull();
    expect(
      view.container.querySelector('output[aria-busy="true"]')?.parentElement?.className,
    ).toContain("min-h-[max(var(--panel-state-min-h),80dvh)]");
    const card = view.container.querySelector<HTMLElement>("article");
    expect(card).not.toBeNull();
    expect(card?.className).toContain("py-2");
    expect(card?.querySelector(":scope > header")).not.toBeNull();
    expect(card?.querySelectorAll(":scope > div > div")).toHaveLength(3);
  });

  test("surfaces the error state and retries the same query", () => {
    funding = undefined;
    isError = true;
    const view = renderDom(<MobileFundingHistoryList />);

    expect(view.getByText("Couldn't load funding history")).not.toBeNull();
    fireEvent.click(view.getByRole("button", { name: "Retry" }));
    expect(refetchCalls).toBe(1);
  });
});

describe("MobileFundingHistoryList pagination", () => {
  test("appends newly fetched entries to the loaded pages instead of replacing them", () => {
    funding = Array.from({ length: 21 }, (_, index) => makeEntry(index, { coin: `C${index}` }));
    const view = renderDom(<MobileFundingHistoryList />);

    expect(view.container.querySelectorAll("[data-mobile-funding-entry]")).toHaveLength(20);
    expect(view.container.textContent).toContain("1–20 of 21");

    fireEvent.click(view.getByRole("button", { name: "Next page" }));
    expect(view.container.querySelectorAll("[data-mobile-funding-entry]")).toHaveLength(1);
    expect(view.container.textContent).toContain("21–21 of 21");

    funding = [...(funding ?? []), makeEntry(21, { coin: "C21" })];
    view.rerender(<MobileFundingHistoryList />);

    expect(view.container.querySelectorAll("[data-mobile-funding-entry]")).toHaveLength(2);
    expect(view.container.textContent).toContain("C20");
    expect(view.container.textContent).toContain("C21");
    expect(view.container.textContent).toContain("21–22 of 22");
  });
});
