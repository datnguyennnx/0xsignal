/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import type { OpenOrder } from "@0xsignal/shared";

import { stubFetch } from "@/test/fixtures";
import { stubModule, type ModuleStubScope } from "../../../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../../../test/render";

import { CONNECT_WALLET_KEYS, useAppStore } from "@/stores/use-app-store";
import { useAuthStore } from "@/stores/use-auth-store";
import { useMarketDataStore } from "@/stores/use-market-data-store";

import * as effectiveAddressModule from "@/hooks/use-effective-address";
import * as userFundingModule from "@/hooks/use-user-funding";
import * as sidePanelModule from "@/components/app-side-panel";
import * as connectWalletModule from "@/components/connect-wallet-loader";
import * as mobileShellModule from "@/layouts/mobile/mobile-shell";
import * as portfolioModule from "@/features/portfolio/hooks/use-portfolio-data";
import * as actionsModule from "@/features/trade/hooks/use-position-actions";
import * as dataModule from "@/features/trade/hooks/use-position-management-data";
import * as metaModule from "@/features/trade/hooks/use-hyperliquid-meta";
import * as balancesModule from "@/features/trade/hooks/use-user-balances";
import * as userDataModule from "@/features/trade/hooks/use-user-data";

import { WalletRoot } from "@/components/wallet-provider";
import { PositionManagement } from "@/features/trade/components/position-management";
import { PositionsConnectAction } from "@/features/trade/components/balance-table-sections";
import type { PositionRow } from "@/features/trade/components/positions-table";
import { MobileAccountDetail } from "@/features/trade/mobile/mobile-account-detail";
import { MobilePositionCard } from "@/features/trade/mobile/mobile-position-card";
import { MobilePositionsPanel } from "@/features/trade/mobile/mobile-positions-panel";

const OWN = "0x0000000000000000000000000000000000000001";
const WHALE = "0x0000000000000000000000000000000000000002";
const WALLET_KEY = CONNECT_WALLET_KEYS.tradePositionManagement;

const noop = (): void => undefined;

const DESKTOP_TAB_LABELS = [
  "Balances",
  "Positions",
  "Open Orders",
  "TWAP",
  "Trade History",
  "Funding History",
  "Order History",
] as const;

const ACCOUNT_SECTIONS = ["Open Orders", "Assets", "Info"] as const;

const COUNTS = { balances: 2, positions: 1, openOrders: 1 };

const btcPosition: PositionRow["position"] = {
  coin: "BTC",
  szi: "10",
  entryPx: "24000",
  positionValue: "25000",
  liquidationPx: "20000",
  marginUsed: "1000",
  unrealizedPnl: "1000",
  returnOnEquity: "0.1",
  cumFunding: { sinceOpen: "0" },
  leverage: { type: "cross", value: 10 },
};
const positions: PositionRow[] = [{ position: btcPosition }];

const openOrder: OpenOrder = {
  coin: "BTC",
  side: "B",
  sz: "0.1",
  limitPx: "62000",
  oid: 1,
  timestamp: 1_700_000_000_000,
  origSz: "0.1",
  orderType: "Limit",
  triggerCondition: "",
  triggerPx: "",
  isTrigger: false,
  isPositionTpsl: false,
  reduceOnly: false,
  cloid: null,
};

const emptyQuery = () => ({
  data: [],
  isLoading: false,
  isPending: false,
  isError: false,
  refetch: noop,
});

const balanceView = () => ({
  positions,
  marginSummary: {
    accountValue: "9000",
    totalNtlPos: "18000",
    totalRawUsd: "9000",
    totalMarginUsed: "4500",
  },
  usdcTotalBalance: 9000,
  usdcAvailableBalance: 8000,
  totalUnrealizedPnl: 1500,
  effectiveAccountTotal: 9000,
  effectiveAvailableBalance: 8000,
  balanceCount: 2,
  positionsCount: 1,
  isChLoading: false,
  state: { status: "ready" as const, data: {}, stale: false },
  refetch: noop,
});

let ownAddress: string | undefined;
let scopes: ModuleStubScope[] = [];
let mountKeys: Set<string>;
let hiddenCalls: boolean[];
let chLoading: boolean;
let openOrdersLoading: boolean;
let openOrdersEmpty: boolean;
let historicalLoading: boolean;
let closeMarketCalls: Array<[string, string, boolean]>;
let closeLimitCalls: Array<{ coin: string; sz: number; isLong: boolean; markPx: number }>;
let cancelOrderCalls: Array<[string, number]>;
let warmCalls: number;
let balanceHookCalls: number;
let openOrdersHookCalls: number;

const realFetch = globalThis.fetch;

const ownedOpenOrdersQuery = () => ({
  ...emptyQuery(),
  isLoading: openOrdersLoading,
  data: openOrdersLoading || openOrdersEmpty ? [] : [openOrder],
});

const installStubs = ({
  realPositionActions = false,
}: { realPositionActions?: boolean } = {}): void => {
  const installed: ModuleStubScope[] = [
    stubModule(effectiveAddressModule, () => ({
      useOwnAddress: () => ownAddress,
      useWhaleAddress: () => undefined,
      useIsSigningDisabled: () => ownAddress === undefined,
    })),
    stubModule(dataModule, () => ({
      usePositionManagementData: (readOnlyAddress?: string) => {
        const readOnly = readOnlyAddress !== undefined;
        return {
          readOnly,
          signingDisabled: readOnly,
          positions,
          isChLoading: chLoading,
          isChError: false,
          retryPositions: noop,
          openOrdersCount: 1,
          isOoLoading: openOrdersLoading,
          tabCounts: COUNTS,
          balances: { ...balanceView(), isChLoading: chLoading },
          openOrders: ownedOpenOrdersQuery(),
        };
      },
    })),
    stubModule(balancesModule, () => ({
      useUserBalances: () => {
        balanceHookCalls += 1;
        return balanceView();
      },
      useWhaleBalances: () => {
        balanceHookCalls += 1;
        return balanceView();
      },
    })),
    stubModule(userDataModule, () => ({
      useClearinghouseState: emptyQuery,
      useSpotClearinghouseState: emptyQuery,
      useOpenOrders: () => {
        openOrdersHookCalls += 1;
        return ownedOpenOrdersQuery();
      },
      useHistoricalOrders: () => ({ ...emptyQuery(), isLoading: historicalLoading }),
      useUserFills: emptyQuery,
    })),
    stubModule(portfolioModule, () => ({
      useWhaleClearinghouseState: emptyQuery,
      useWhaleSpotClearinghouseState: emptyQuery,
      useWhaleOpenOrders: () => {
        openOrdersHookCalls += 1;
        return ownedOpenOrdersQuery();
      },
      useWhaleFills: emptyQuery,
      useWhaleFunding: emptyQuery,
      useWhaleHistoricalOrders: () => ({ ...emptyQuery(), isLoading: historicalLoading }),
    })),
    stubModule(userFundingModule, () => ({ useUserFunding: emptyQuery })),
    stubModule(metaModule, () => ({
      useHyperliquidMeta: () => ({
        meta: [],
        state: { status: "ready", data: [], stale: false },
        refetch: noop,
        isLoading: false,
        error: null,
        getPrecision: () => ({ pxDecimals: 6, szDecimals: 4, maxLeverage: 50 }),
        getAssetIndex: () => 0,
        precisionMap: new Map(),
      }),
    })),
    stubModule(sidePanelModule, () => ({
      useCoinContextPanel: () => ({ activeCoin: null, openCoin: noop, close: noop }),
    })),
    stubModule(mobileShellModule, () => ({
      useMobileChrome: () => ({
        hidden: false,
        setHidden: (next: boolean) => {
          hiddenCalls.push(next);
        },
      }),
    })),
    stubModule(connectWalletModule, () => ({
      ConnectWalletMount: (props: { mountKey: string }) => {
        mountKeys.add(props.mountKey);
        return <div data-testid="wallet-mount" />;
      },
      warmConnectDialog: () => {
        warmCalls += 1;
      },
    })),
  ];

  if (!realPositionActions) {
    installed.push(
      stubModule(actionsModule, () => ({
        usePositionActions: () => ({
          handleCancelOrder: (coin: string, oid: number) => {
            cancelOrderCalls.push([coin, oid]);
          },
          handleCancelAllConfirm: () => true,
          handleCloseMarket: (coin: string, size: string, isLong: boolean) => {
            closeMarketCalls.push([coin, size, isLong]);
          },
          submitCloseLimit: (input: (typeof closeLimitCalls)[number]) => {
            closeLimitCalls.push(input);
            return true;
          },
          isCancelPending: false,
          isPlacePending: false,
        }),
      })),
    );
  }

  scopes = installed;
};

const wrap = (element: ReactElement) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter>{element}</MemoryRouter>
  </QueryClientProvider>
);

const wrapInWalletRoot = (element: ReactElement) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <WalletRoot>
      <MemoryRouter>{element}</MemoryRouter>
    </WalletRoot>
  </QueryClientProvider>
);

type View = ReturnType<typeof renderDom>;

const tabNamed = (view: View, label: string) =>
  view.getByRole("tab", { name: new RegExp(`^${label}`) });

const renderPanel = (readOnlyAddress?: string): View =>
  renderDom(
    wrap(
      readOnlyAddress === undefined ? (
        <MobilePositionsPanel />
      ) : (
        <MobilePositionsPanel readOnlyAddress={readOnlyAddress} />
      ),
    ),
  );

const accountView = (view: View): string | null =>
  view.container.querySelector<HTMLElement>("[data-account-view]")?.dataset.accountView ?? null;

const sectionHeading = (view: View, label: string) =>
  view.getByRole("heading", { name: new RegExp(`^${label}`) });

const openHistory = (view: View): void => {
  fireEvent.click(view.getByRole("button", { name: "History" }));
};

const accountSection = (view: View, name: string): HTMLElement =>
  view.container.querySelector<HTMLElement>(`[data-account-section="${name}"]`)!;

const accountPart = (view: View, name: string): HTMLElement =>
  view.container.querySelector<HTMLElement>(`[data-account-part="${name}"]`)!;

const openDetail = (view: View): HTMLElement =>
  view.getByRole("tablist", { name: "Account views" });

beforeEach(() => {
  ownAddress = OWN;
  mountKeys = new Set();
  hiddenCalls = [];
  chLoading = false;
  openOrdersLoading = false;
  openOrdersEmpty = false;
  historicalLoading = false;
  closeMarketCalls = [];
  closeLimitCalls = [];
  cancelOrderCalls = [];
  warmCalls = 0;
  balanceHookCalls = 0;
  openOrdersHookCalls = 0;
  useAuthStore.setState({ token: "test-token", isAuthenticated: true });
  useAppStore.setState({ connectWalletOpen: {} });
  useMarketDataStore.setState({ allMids: { BTC: 30000 } });
  stubFetch({});
  installStubs();
});

afterEach(() => {
  cleanup();
  for (const scope of scopes.splice(0)) scope.restore();
  document.querySelector("#overlay-root")?.replaceChildren();
  globalThis.fetch = realFetch;
  useAuthStore.setState({ token: null, isAuthenticated: false });
  useMarketDataStore.setState({ allMids: {} });
});

describe("root account sections", () => {
  test("shows the account data inline with plain headers and no chip row", () => {
    const view = renderPanel();

    expect(view.queryByRole("group", { name: "Account" }) === null).toBe(true);
    expect(view.container.querySelector("[data-account-chips]") === null).toBe(true);
    expect(view.queryByRole("tablist") === null).toBe(true);

    for (const label of ACCOUNT_SECTIONS) {
      expect(sectionHeading(view, label)).not.toBeNull();
    }
    expect(sectionHeading(view, "Open Orders").textContent).toContain("(1)");
    expect(sectionHeading(view, "Assets").textContent).toContain("(1)");
    expect(sectionHeading(view, "Info").textContent).not.toContain("(");

    const openOrders = accountSection(view, "open-orders");
    expect(openOrders.textContent).toContain("BTC");
    expect(openOrders.textContent).toContain("Buy");
    expect(openOrders.textContent).toContain("$62,000.00");

    const assets = accountSection(view, "assets");
    expect(assets.textContent).toContain("BTC");
    expect(assets.textContent).toContain("Long");

    const info = accountSection(view, "info");
    expect(within(info).getByText("Portfolio Value")).not.toBeNull();
    expect(within(info).getByText("Unrealized PNL")).not.toBeNull();
    expect(within(info).getByText("Account Ratio")).not.toBeNull();
    expect(within(info).getByText("Account Leverage")).not.toBeNull();
    expect(info.textContent).toContain("$9,000.00");
    expect(info.textContent).toContain("+50.00%");
    expect(info.textContent).toContain("2.00x");

    const history = view.getByRole("button", { name: "History" });
    expect(history.className).toContain("underline");

    expect(view.getAllByTestId("wallet-mount").length).toBe(1);
    expect([...mountKeys]).toEqual([WALLET_KEY]);
    expect(view.container.querySelector('[data-role="card"]') === null).toBe(true);
    expect(view.container.querySelector("[data-mobile-account-detail]") === null).toBe(true);
  });

  test("the History text link pushes the detail with all seven tabs, back and hidden nav", () => {
    const view = renderPanel();
    openHistory(view);

    const tabs = openDetail(view);
    expect(within(tabs).getAllByRole("tab").length).toBe(DESKTOP_TAB_LABELS.length);
    for (const label of DESKTOP_TAB_LABELS) {
      expect(tabNamed(view, label)).not.toBeNull();
    }
    expect(tabNamed(view, "Trade History").getAttribute("aria-selected")).toBe("true");
    expect(accountView(view)).toBe("trade-history");
    expect(view.getByRole("button", { name: "Previous page" })).not.toBeNull();

    const detail = view.container.querySelector<HTMLElement>("[data-mobile-account-detail]");
    expect(detail?.className).not.toContain("bg-(--surface-canvas)");
    expect(detail?.className).not.toContain("backdrop-blur");
    const header = detail?.querySelector<HTMLElement>("[data-mobile-page-header]");
    expect(header?.className).not.toContain("bg-(--surface-canvas)");
    expect(header?.className).not.toContain("backdrop-blur");
    const tabStrip = detail?.querySelector<HTMLElement>("[data-mobile-tab-strip]");
    expect(tabStrip?.className).not.toContain("bg-(--surface-canvas)");
    expect(tabStrip?.parentElement?.className).not.toContain("bg-(--surface-canvas)");
    const back = view.getByRole("button", { name: "Back" });
    expect(back.dataset.mobileIconSurface).toBe("glass");
    expect(back.dataset.role).toBe("pill");
    expect(back.dataset.material).toBe("thin");
    expect(view.container.querySelector('[data-role="card"]') === null).toBe(true);
    expect(hiddenCalls).toEqual([true]);

    fireEvent.click(back);
    expect(view.queryByRole("tablist") === null).toBe(true);
    expect(view.getByRole("heading", { name: /^Open Orders/ })).not.toBeNull();
    expect(hiddenCalls).toEqual([true, false]);
  });

  test("every desktop tab is reachable from the detail segmented control", () => {
    const view = renderPanel();
    openHistory(view);

    for (const label of DESKTOP_TAB_LABELS) {
      fireEvent.click(tabNamed(view, label));
      expect(tabNamed(view, label).getAttribute("aria-selected")).toBe("true");
    }

    fireEvent.click(tabNamed(view, "Balances"));
    expect(view.getByText("Total Balance")).not.toBeNull();

    fireEvent.click(tabNamed(view, "Positions"));
    expect(view.getByRole("button", { name: "Close Market" })).not.toBeNull();

    fireEvent.click(tabNamed(view, "Open Orders"));
    expect(view.container.textContent).toContain("Cancel All");

    fireEvent.click(tabNamed(view, "TWAP"));
    expect(view.container.textContent).toMatch(/no active twap orders/i);
    expect(view.queryByRole("button", { name: /twap/i }) === null).toBe(true);

    for (const label of ["Trade History", "Funding History", "Order History"]) {
      fireEvent.click(tabNamed(view, label));
      expect(view.getByRole("button", { name: "Previous page" })).not.toBeNull();
    }
  });
});

describe("MobilePositionCard", () => {
  test("prints the priority fields and the desktop close actions", () => {
    const onCloseMarket = mock((..._args: [string, string, boolean]) => undefined);
    const onCloseLimit = mock(
      (..._args: [{ coin: string; sz: number; isLong: boolean; markPx: number }]) => undefined,
    );
    const view = renderDom(
      wrap(
        <MobilePositionCard
          position={btcPosition}
          onCloseMarket={onCloseMarket}
          onCloseLimit={onCloseLimit}
        />,
      ),
    );

    const text = view.container.textContent ?? "";
    expect(text).toContain("BTC");
    expect(text).toContain("Long");
    expect(text).toMatch(/10(\.00)?\s*BTC/);
    expect(text).toContain("$24,000.00");
    expect(text).toContain("$30,000.00");
    expect(text).toContain("$20,000.00");
    expect(text).toContain("+$1,000.00");
    expect(text).toContain("+10.00%");

    const link = view.getByRole("link", { name: /BTC/ });
    expect(link.getAttribute("href")).toBe("/trade/BTC");

    fireEvent.click(view.getByRole("button", { name: "Close Market" }));
    expect(view.getByRole("dialog").textContent).toContain("BTC");
    fireEvent.click(view.getByRole("button", { name: "Confirm Close" }));
    expect(onCloseMarket).toHaveBeenCalledWith("BTC", "10", true);

    fireEvent.click(view.getByRole("button", { name: "Close Limit" }));
    expect(onCloseLimit).toHaveBeenCalledWith({
      coin: "BTC",
      sz: 10,
      isLong: true,
      markPx: 30000,
    });

    expect(view.queryByRole("button", { name: /add margin/i }) === null).toBe(true);
    expect(view.queryByRole("button", { name: /tp\/sl/i }) === null).toBe(true);
    expect(view.queryByText(/view tp\/sl/i) === null).toBe(true);
  });

  test("read-only hides the mutating actions but keeps the row readable", () => {
    const view = renderDom(wrap(<MobilePositionCard position={btcPosition} readOnly />));

    expect(view.container.textContent).toContain("BTC");
    expect(view.queryByRole("button", { name: "Close Market" }) === null).toBe(true);
    expect(view.queryByRole("button", { name: "Close Limit" }) === null).toBe(true);
    expect(view.getByRole("link", { name: /BTC/ })).not.toBeNull();
  });
});

describe("MobilePositionsPanel composition", () => {
  test("keeps one mount across the inline sections and the pushed detail", () => {
    const view = renderPanel();
    expect(view.getAllByTestId("wallet-mount").length).toBe(1);
    expect([...mountKeys]).toEqual([WALLET_KEY]);

    expect(accountSection(view, "open-orders").textContent).toContain("BTC");
    expect(accountSection(view, "assets").textContent).toContain("BTC");
    expect(view.getByText("Portfolio Value")).not.toBeNull();
    expect(view.getByText("Unrealized PNL")).not.toBeNull();
    expect(view.container.textContent).toContain("$9,000.00");
    expect(view.container.textContent).toContain("+50.00%");
    expect(view.container.textContent).toContain("2.00x");

    openHistory(view);
    expect(view.getAllByTestId("wallet-mount").length).toBe(1);
    expect(accountView(view)).toBe("trade-history");
    expect(view.container.querySelector("[data-account-section]") === null).toBe(true);

    fireEvent.click(tabNamed(view, "Balances"));
    expect(view.container.textContent).toContain("$8,000.00");
    expect(view.container.textContent).toMatch(/available/i);
  });

  test("positions loading renders card-shaped rows instead of fixed blocks", () => {
    chLoading = true;
    const view = renderPanel();

    expect(view.container.querySelector('output[aria-busy="true"]')?.textContent).toContain(
      "Loading positions",
    );
    expect(view.queryByText("No open positions")).toBeNull();
    const skeletons = view.container.querySelectorAll<HTMLElement>("[data-mobile-position]");
    expect(skeletons.length).toBe(2);
    for (const skeleton of skeletons) {
      expect(skeleton.getAttribute("aria-hidden")).toBe("true");
      expect(skeleton.querySelectorAll("dl > div")).toHaveLength(6);
    }
  });

  test("open orders loading mirrors the column header and two four-column rows", () => {
    openOrdersLoading = true;
    const view = renderPanel();
    const section = accountSection(view, "open-orders");

    expect(section.querySelector('output[aria-busy="true"]')?.textContent).toContain(
      "Loading open orders",
    );
    expect(section.textContent).not.toContain("No open orders.");
    const grids = [
      ...section.querySelectorAll<HTMLElement>('[aria-hidden="true"] [class*="grid-cols-"]'),
    ];
    expect(grids).toHaveLength(3);
    for (const row of grids) expect(row.children).toHaveLength(4);
    expect(section.querySelector<HTMLElement>('[aria-hidden="true"]')?.className).toContain(
      "min-h-[max(var(--panel-state-min-h),80dvh)]",
    );
  });

  test("settled empty open orders keep the empty copy instead of a skeleton", () => {
    openOrdersEmpty = true;
    const view = renderPanel();
    const section = accountSection(view, "open-orders");

    expect(section.textContent).toContain("No open orders.");
    expect(section.querySelector('output[aria-busy="true"]') === null).toBe(true);
  });

  test("detail open-orders loading mirrors the card header, field rows, and cancel placeholder", () => {
    openOrdersLoading = true;
    const view = renderPanel();
    openHistory(view);
    fireEvent.click(tabNamed(view, "Open Orders"));
    const part = accountPart(view, "open-orders");

    expect(part.querySelector('output[aria-busy="true"]')?.textContent).toContain(
      "Loading open orders",
    );
    const cards = [...part.querySelectorAll<HTMLElement>("article")];
    expect(cards).toHaveLength(2);
    for (const card of cards) {
      expect(card.className).toContain("py-2");
      expect(card.querySelectorAll("header > [data-slot='skeleton']")).toHaveLength(4);
      expect(card.querySelectorAll(":scope > div > div")).toHaveLength(6);
      expect(card.querySelectorAll(":scope > [data-slot='skeleton']")).toHaveLength(1);
    }
    expect(part.textContent).not.toContain("No open orders");
    expect(cards[0]?.closest("[aria-hidden='true']")?.className).toContain("min-h-");
  });

  test("order history loading mirrors the card header and eight field rows", () => {
    historicalLoading = true;
    const view = renderPanel();
    openHistory(view);
    fireEvent.click(tabNamed(view, "Order History"));

    const list = view.getByText("Loading order history").parentElement!;
    expect(list.className).toContain("min-h-[max(var(--panel-state-min-h),80dvh)]");
    const cards = [...list.querySelectorAll<HTMLElement>("article")];
    expect(cards).toHaveLength(3);
    for (const card of cards) {
      expect(card.className).toContain("py-2.5");
      expect(card.querySelectorAll(":scope > div > div")).toHaveLength(8);
    }
  });

  test("account summary and balances reuse the screen's single balances read", () => {
    const view = renderPanel();

    expect(view.getByText("Portfolio Value")).not.toBeNull();
    expect(view.container.textContent).toContain("$9,000.00");
    openHistory(view);
    fireEvent.click(tabNamed(view, "Balances"));
    expect(view.container.textContent).toContain("$8,000.00");

    expect(balanceHookCalls).toBe(0);
    expect(openOrdersHookCalls).toBe(0);
  });

  test("inline and pushed surfaces render the same shared account parts", () => {
    const view = renderPanel();

    expect(accountPart(view, "summary").textContent).toContain("Portfolio Value");
    expect(accountPart(view, "summary").textContent).toContain("$9,000.00");
    expect(accountPart(view, "positions").textContent).toContain("BTC");

    openHistory(view);

    expect(accountPart(view, "summary").textContent).toContain("Unified Account");
    expect(accountPart(view, "summary").textContent).toContain("+50.00%");
    expect(accountPart(view, "summary").textContent).toContain("2.00x");

    fireEvent.click(tabNamed(view, "Positions"));

    expect(accountPart(view, "positions").textContent).toContain("BTC");
    expect(accountPart(view, "positions").textContent).toContain("Long");
    expect(view.getByRole("button", { name: "Close Market" })).not.toBeNull();
  });

  test("one view controller restores the entry tab when the detail is reopened", () => {
    const view = renderPanel();

    openHistory(view);
    fireEvent.click(tabNamed(view, "Balances"));
    expect(accountView(view)).toBe("balances");

    fireEvent.click(view.getByRole("button", { name: "Back" }));
    expect(view.queryByRole("tablist") === null).toBe(true);

    openHistory(view);
    expect(accountView(view)).toBe("trade-history");
  });

  test("close market and close limit call the shared position actions", () => {
    const view = renderPanel();
    openHistory(view);
    fireEvent.click(tabNamed(view, "Positions"));

    fireEvent.click(view.getByRole("button", { name: "Close Market" }));
    expect(view.getByRole("dialog").textContent).toContain("BTC");
    fireEvent.click(view.getByRole("button", { name: "Confirm Close" }));
    expect(closeMarketCalls).toEqual([["BTC", "10", true]]);

    fireEvent.click(view.getByRole("button", { name: "Close Limit" }));
    expect(view.getByRole("dialog").textContent).toContain("BTC");
  });

  test("open orders expose Cancel and Cancel All against the shared actions", () => {
    const view = renderPanel();
    openHistory(view);
    fireEvent.click(tabNamed(view, "Open Orders"));

    expect(view.container.textContent).toContain("Cancel All");

    fireEvent.click(view.getByRole("button", { name: "Cancel" }));
    expect(cancelOrderCalls).toEqual([["BTC", 1]]);

    fireEvent.click(view.getByRole("button", { name: "Cancel All" }));
    expect(view.getByRole("dialog")).not.toBeNull();
  });

  test("read-only keeps the detail reachable but hides every mutating action", () => {
    const view = renderPanel(WHALE);

    expect(view.getByText("Portfolio Value")).not.toBeNull();
    expect(view.getAllByTestId("wallet-mount").length).toBe(1);
    expect(view.container.textContent).toContain("BTC");
    expect(view.queryByRole("button", { name: "Close Market" }) === null).toBe(true);
    expect(view.queryByRole("button", { name: "Close Limit" }) === null).toBe(true);

    openHistory(view);
    fireEvent.click(tabNamed(view, "Positions"));
    expect(view.container.textContent).toContain("BTC");
    expect(view.queryByRole("button", { name: "Close Market" }) === null).toBe(true);
    expect(view.queryByRole("button", { name: "Close Limit" }) === null).toBe(true);

    fireEvent.click(tabNamed(view, "Open Orders"));
    expect(view.container.textContent).toContain("BTC");
    expect(view.queryByRole("button", { name: "Cancel" }) === null).toBe(true);
    expect(view.queryByRole("button", { name: "Cancel All" }) === null).toBe(true);
  });

  test("there is no Add Margin, no TP/SL position action and no TWAP entry", () => {
    const view = renderPanel();
    openHistory(view);

    expect(view.container.textContent).not.toMatch(/add margin/i);
    expect(view.queryByRole("button", { name: /tp\/sl/i }) === null).toBe(true);
    expect(view.queryByText(/view tp\/sl/i) === null).toBe(true);

    fireEvent.click(tabNamed(view, "TWAP"));
    expect(accountView(view)).toBe("twap");
    expect(view.queryByRole("button", { name: /twap/i }) === null).toBe(true);
    expect(view.container.textContent).not.toMatch(/add margin/i);
    expect(view.container.textContent).toMatch(/no active twap orders/i);
  });
});

describe("MobilePositionsPanel gates", () => {
  test("no wallet keeps the connect notice inline and hides the sections", () => {
    ownAddress = undefined;
    const view = renderPanel();

    expect(view.queryByRole("tablist") === null).toBe(true);
    expect(view.container.querySelector("[data-account-section]") === null).toBe(true);
    expect(view.queryByRole("heading", { name: /^Open Orders/ }) === null).toBe(true);

    const gate = view.container.querySelector<HTMLElement>("[data-account-gate]");
    expect(gate).not.toBeNull();
    const notice = view.getByText("Connect a wallet to see balances, positions, and open orders.");
    const connect = view.getByRole("button", { name: "Connect Wallet" });
    expect(notice.nextElementSibling).toBe(connect);
    expect(view.getAllByTestId("wallet-mount").length).toBe(1);
    expect([...mountKeys]).toEqual([WALLET_KEY]);

    fireEvent.click(connect);
    expect(useAppStore.getState().connectWalletOpen[WALLET_KEY]).toBe(true);
  });

  test("an anonymous wallet reuses the sign-in gate copy inline", () => {
    ownAddress = OWN;
    useAuthStore.setState({ token: null, isAuthenticated: false });
    const view = renderPanel();

    expect(view.queryByRole("tablist") === null).toBe(true);
    expect(view.container.querySelector("[data-account-section]") === null).toBe(true);
    expect(
      view.getByText("Sign in to view your positions, balances, and open orders."),
    ).not.toBeNull();
    const signIn = view.getByRole("button", { name: "Sign In" });
    expect(view.getAllByTestId("wallet-mount").length).toBe(1);
    expect(view.container.querySelector('output[aria-busy="true"]') === null).toBe(true);

    fireEvent.click(signIn);
    expect(useAppStore.getState().connectWalletOpen[WALLET_KEY]).toBe(true);
  });

  test("connect gates and the shared connect action warm the dialog on contact", () => {
    ownAddress = undefined;
    const view = renderPanel();
    const connect = view.getByRole("button", { name: "Connect Wallet" });
    fireEvent.pointerDown(connect);
    fireEvent.touchStart(connect);
    expect(warmCalls).toBe(2);

    const action = renderDom(<PositionsConnectAction context={WALLET_KEY} />);
    const actionButton = within(action.container).getByRole("button", { name: "Connect Wallet" });
    fireEvent.pointerDown(actionButton);
    expect(warmCalls).toBe(3);
  });

  test("the pushed detail reuses the inline gate notice part", () => {
    ownAddress = undefined;
    const inline = renderPanel();
    const inlineGate = accountPart(inline, "gate");
    const inlineConnect = inline.getByRole("button", { name: "Connect Wallet" });

    const pushed = renderDom(
      wrap(<MobileAccountDetail entry="open-orders" readOnlyAddress={undefined} onBack={noop} />),
    );
    const pushedGate = accountPart(pushed, "gate");
    const pushedConnect = within(pushedGate).getByRole("button", { name: "Connect Wallet" });

    expect(pushedGate.className).toBe(inlineGate.className);
    expect(pushedConnect.className).toBe(inlineConnect.className);
    expect(
      within(pushedGate).getByText("Connect a wallet to see balances, positions, and open orders."),
    ).not.toBeNull();
    expect(within(pushed.container).getAllByTestId("wallet-mount").length).toBe(1);
  });
});

describe("desktop position management", () => {
  test("still renders its own tab shell and balances table, without mobile cards", () => {
    const view = renderDom(wrap(<PositionManagement />));

    expect(view.getAllByRole("tab").length).toBe(DESKTOP_TAB_LABELS.length);
    expect(view.getByText("Total Balance")).not.toBeNull();
    expect(view.queryByRole("button", { name: "Close Market" }) === null).toBe(true);
    expect(view.getAllByTestId("wallet-mount").length).toBe(1);
  });
});

describe("MobileAccountDetail wallet boundary", () => {
  const mountDetail = async (readOnlyAddress?: string): Promise<View> => {
    for (const scope of scopes.splice(0)) scope.restore();
    installStubs({ realPositionActions: true });

    const view = renderDom(
      wrapInWalletRoot(
        <MobileAccountDetail entry="open-orders" readOnlyAddress={readOnlyAddress} onBack={noop} />,
      ),
    );

    await waitFor(() => {
      expect(view.getByRole("tablist", { name: "Account views" })).not.toBeNull();
    });
    return view;
  };

  test("the connected detail resolves wagmi hooks from its own boundary", async () => {
    const view = await mountDetail();

    expect(accountView(view)).toBe("open-orders");
    expect(view.container.textContent).toContain("Cancel All");
  });

  test("the read-only detail resolves wagmi hooks from its own boundary", async () => {
    const view = await mountDetail(WHALE);

    expect(accountView(view)).toBe("open-orders");
    expect(view.queryByRole("button", { name: "Cancel" }) === null).toBe(true);
  });
});
