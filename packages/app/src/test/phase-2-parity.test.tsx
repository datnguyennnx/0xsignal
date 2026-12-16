/// <reference types="bun-types" />
/*
 * Level-0 parity contract: no desktop Asset Detail / Trade action may be missing on mobile.
 * The flat Trade root stacks market header, chart, one 4/6 compact book + quick-order split, and
 * inline account sections; account / book / chart / market / picker are pushed views over the
 * same screen, and the chart view adds the session card and the symmetric book.
 * `desktopTrigger` cites the desktop file:line that owns each action.
 */
import "../../test/setup";

import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, waitFor, within } from "@testing-library/react";
import { type ComponentType } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import {
  AVAILABLE_INDICATORS,
  createIndicatorInstanceId,
  normalizeIndicatorParams,
  type ActiveIndicator,
  type ChartDataPoint,
  type OpenOrder,
} from "@0xsignal/shared";

import type { MarketPrice } from "@/services/api";
import { DEFAULT_SIG_FIGS } from "@/core/utils/formatters";
import type { DisplayOrderbookLevel, OrderbookData } from "@/core/utils/hyperliquid";
import type { TradeTick } from "@/features/trade/lib/trade-tick";
import type { PositionRow } from "@/features/trade/components/positions-table";
import { MobileShell } from "@/layouts/mobile/mobile-shell";
import { defaultInstrumentPath } from "@/lib/route-registry";

import { market, stubFetch } from "@/test/fixtures";
import { CONNECT_WALLET_KEYS, useAppStore } from "@/stores/use-app-store";
import { useAuthStore } from "@/stores/use-auth-store";
import { useMarketDataStore } from "@/stores/use-market-data-store";
import { useTradeUIStore } from "@/stores/use-trade-ui-store";

import { cleanup, renderDom } from "../../test/render";
import { stubModule, type ModuleStubScope } from "../../test/isolate";

import * as alertLevelsModule from "@/features/asset-detail/hooks/use-alert-levels";
import * as fundingCountdownModule from "@/features/asset-detail/hooks/use-funding-countdown";
import * as previewModule from "@/features/alerts/lib/preview";
import * as chartEngineModule from "@/features/chart/hooks/use-chart-engine";
import * as chartFeedModule from "@/features/chart/hooks/use-chart-feed";
import * as indicatorsModule from "@/features/chart/hooks/use-indicators";
import * as sidePanelModule from "@/components/app-side-panel";
import * as connectWalletModule from "@/components/connect-wallet-loader";
import * as effectiveAddressModule from "@/hooks/use-effective-address";
import * as userFundingModule from "@/hooks/use-user-funding";
import * as portfolioModule from "@/features/portfolio/hooks/use-portfolio-data";
import * as actionsModule from "@/features/trade/hooks/use-position-actions";
import * as dataModule from "@/features/trade/hooks/use-position-management-data";
import * as metaModule from "@/features/trade/hooks/use-hyperliquid-meta";
import * as balancesModule from "@/features/trade/hooks/use-user-balances";
import * as userDataModule from "@/features/trade/hooks/use-user-data";
import * as tradeListModule from "@/features/trade/hooks/use-trade-list";
import * as liveAssetCtxModule from "@/features/trade/hooks/use-live-asset-ctx";
import * as allMidsModule from "@/features/trade/hooks/use-all-mids";
import * as annotationModule from "@/features/trade/hooks/use-trade-annotation";
import * as logoModule from "@/features/trade/hooks/use-hyperliquid-symbol-logo";
import * as visibleAssetCtxModule from "@/features/trade/hooks/use-visible-asset-ctx";
import * as visibleCoinWindowModule from "@/features/trade/hooks/use-visible-coin-window";
import * as orderbookHookModule from "@/features/trade/hooks/use-hyperliquid-orderbook";
import * as wsModule from "@/features/trade/hooks/use-hyperliquid-ws";
import * as placeOrderModule from "@/features/trade/hooks/use-place-order";
import * as adjustLeverageMutationModule from "@/features/trade/hooks/use-adjust-leverage-mutation";
import * as marginModeMutationModule from "@/features/trade/hooks/use-margin-mode-mutation";

import { MobileAssetDetail } from "@/features/asset-detail/mobile/mobile-asset-detail";

type Region = "header" | "chart" | "book" | "trade" | "positions";
type Status = "n/a" | "dead" | "absent";
type Role =
  | "button"
  | "tab"
  | "tablist"
  | "searchbox"
  | "combobox"
  | "link"
  | "slider"
  | "checkbox"
  | "spinbutton"
  | "radiogroup";

type ProbeScope = "header" | "overlay" | "book" | "trade" | "account" | "pushed";

interface RoleProbe {
  readonly kind: "role";
  readonly role: Role;
  readonly name: string | RegExp;
  readonly scope?: ProbeScope;
  readonly href?: string;
}

interface TextProbe {
  readonly kind: "text";
  readonly text: string | RegExp;
  readonly scope?: ProbeScope;
}

interface SelectorProbe {
  readonly kind: "selector";
  readonly selector: string;
  readonly scope?: ProbeScope;
}

type Probe = RoleProbe | TextProbe | SelectorProbe;

interface StatusExpectation {
  readonly status: Status;
  readonly reason: string;
}

interface DesktopAction {
  readonly id: string;
  readonly region: Region;
  /** Desktop owner, `file:line`; empty is a matrix bug. */
  readonly desktopTrigger: string;
  readonly mobile: Probe | StatusExpectation;
}

const DESKTOP_ACTIONS: readonly DesktopAction[] = [
  // Header: market picker grows into a pushed page; price recovery and the spot contract
  // live on the root header and the pushed market-info page.
  {
    id: "header.market-picker.open",
    region: "header",
    desktopTrigger: "trade-dropdown.tsx:119-128",
    mobile: { kind: "role", role: "button", name: /select market/i, scope: "header" },
  },
  {
    id: "header.market-picker.search",
    region: "header",
    desktopTrigger: "trade-dropdown-panel-parts.tsx:31-42",
    mobile: { kind: "role", role: "searchbox", name: "Search markets", scope: "pushed" },
  },
  {
    id: "header.market-picker.category",
    region: "header",
    desktopTrigger: "trade-dropdown-panel-parts.tsx:68-97",
    mobile: { kind: "role", role: "tablist", name: "Market categories", scope: "pushed" },
  },
  {
    id: "header.market-picker.sort",
    region: "header",
    desktopTrigger: "trade-dropdown.columns.helpers.tsx:49-63",
    mobile: { kind: "role", role: "button", name: /^Sort: /, scope: "pushed" },
  },
  {
    id: "header.market-picker.select",
    region: "header",
    desktopTrigger: "trade-dropdown-panel-parts.tsx:156-170",
    mobile: { kind: "role", role: "button", name: /BTC/, scope: "pushed" },
  },
  {
    id: "header.price-retry",
    region: "header",
    desktopTrigger: "asset-content.tsx:110-128",
    mobile: { kind: "role", role: "button", name: "Retry", scope: "header" },
  },
  {
    id: "header.spot-contract-link",
    region: "header",
    desktopTrigger: "market-terminal-header.tsx:74-89",
    mobile: { kind: "role", role: "link", name: /0x[0-9a-f]/i, scope: "pushed" },
  },

  // Chart: the root card and the pushed chart view share one panel and one toolbar (preset
  // chips, More, VOL); the chart view adds the session card and the symmetric book.
  {
    id: "chart.timeframe-presets",
    region: "chart",
    desktopTrigger: "chart-header.tsx:38-44",
    mobile: { kind: "role", role: "button", name: "4h" },
  },
  {
    id: "chart.more-timeframes",
    region: "chart",
    desktopTrigger: "chart-header.tsx:46-69",
    mobile: { kind: "role", role: "button", name: /^More intervals/ },
  },
  {
    id: "chart.alerts",
    region: "chart",
    desktopTrigger: "chart-controls.tsx:35-37",
    mobile: { kind: "role", role: "link", name: "Alerts", scope: "header" },
  },
  {
    id: "chart.indicators.open",
    region: "chart",
    desktopTrigger: "indicator-button.tsx:49-66",
    mobile: { kind: "role", role: "button", name: /indicators/i, scope: "header" },
  },
  {
    id: "chart.indicators.add",
    region: "chart",
    desktopTrigger: "config-panel.tsx:118-129",
    mobile: { kind: "role", role: "button", name: /^add$/i, scope: "overlay" },
  },
  {
    id: "chart.indicators.update",
    region: "chart",
    desktopTrigger: "config-panel.tsx:118-129",
    mobile: { kind: "role", role: "button", name: /^update$/i, scope: "overlay" },
  },
  {
    id: "chart.indicators.delete",
    region: "chart",
    desktopTrigger: "config-panel.tsx:118-129",
    mobile: { kind: "role", role: "button", name: /^delete$/i, scope: "overlay" },
  },
  {
    id: "chart.reset-overlays",
    region: "chart",
    desktopTrigger: "chart-controls.tsx:43-60",
    mobile: { kind: "role", role: "button", name: /reset all overlays/i },
  },
  {
    id: "chart.fullscreen",
    region: "chart",
    desktopTrigger: "chart-controls.tsx:62-74",
    mobile: { kind: "role", role: "button", name: /fullscreen/i },
  },
  {
    id: "chart.price-click-alert",
    region: "chart",
    desktopTrigger: "use-chart-engine.ts:298-312",
    mobile: { kind: "selector", selector: "[data-tap-inspect]" },
  },
  {
    id: "chart.tap-inspect-ohlc",
    region: "chart",
    desktopTrigger: "chart-ohlc-overlay.tsx:11",
    mobile: { kind: "selector", selector: "[data-tap-inspect]" },
  },
  {
    id: "chart.zoom-pan",
    region: "chart",
    desktopTrigger: "use-chart-engine.ts:147",
    mobile: { kind: "selector", selector: "[data-mobile-chart]" },
  },
  {
    id: "chart.load-older-candles",
    region: "chart",
    desktopTrigger: "use-chart-engine.ts:250",
    mobile: { kind: "selector", selector: "[data-mobile-chart]" },
  },

  // Book: the root split is a flat six-a-side window; the pushed detail owns the
  // Book/Trades switch, the spread strip and the aggregation select.
  {
    id: "book.view-switch",
    region: "book",
    desktopTrigger: "orderbook-widget.tsx:158-181",
    mobile: { kind: "role", role: "tab", name: "Trades", scope: "pushed" },
  },
  {
    id: "book.coin-denomination",
    region: "book",
    desktopTrigger: "orderbook-toolbar.tsx:29-43",
    mobile: {
      status: "absent",
      reason:
        "Desktop toggles base/quote denomination; the flat mobile book is base-size only and the market picker owns the coin.",
    },
  },
  {
    id: "book.precision",
    region: "book",
    desktopTrigger: "orderbook-toolbar.tsx:44-57",
    mobile: { kind: "role", role: "button", name: /^Price precision/, scope: "book" },
  },
  {
    id: "book.row-detail",
    region: "book",
    desktopTrigger: "orderbook-widget.tsx:107-119",
    mobile: { kind: "selector", selector: "[data-orderbook-row]", scope: "pushed" },
  },
  {
    id: "book.trade-tx-link",
    region: "book",
    desktopTrigger: "orderbook-trades.tsx:67-77",
    mobile: { kind: "role", role: "link", name: /open transaction/i, scope: "pushed" },
  },
  {
    // The compact root book prints the last price alone, centred between asks and bids.
    id: "book.last-price",
    region: "book",
    desktopTrigger: "orderbook-depth.tsx:513-521",
    mobile: { kind: "selector", selector: "[data-orderbook-last]", scope: "book" },
  },
  {
    id: "book.mark-price",
    region: "book",
    desktopTrigger: "orderbook-depth.tsx:513-521",
    mobile: {
      status: "absent",
      reason:
        "The compact root book prints the last price only; no mobile surface prints the mark price.",
    },
  },

  // Trade: one shared order form, below the book card and escalating to the full advanced sheet.
  {
    id: "trade.margin-mode.open",
    region: "trade",
    desktopTrigger: "leverage-margin-bar.tsx:29-37",
    mobile: { kind: "role", role: "button", name: /^Margin mode/, scope: "trade" },
  },
  {
    id: "trade.margin-mode.choose",
    region: "trade",
    desktopTrigger: "margin-mode-options.tsx:42-83",
    mobile: { kind: "role", role: "button", name: /use isolated margin/i, scope: "overlay" },
  },
  {
    id: "trade.margin-mode.confirm",
    region: "trade",
    desktopTrigger: "order-form-controller.tsx:230-232",
    mobile: { kind: "role", role: "button", name: /set (isolated|cross)/i, scope: "overlay" },
  },
  {
    id: "trade.leverage.open",
    region: "trade",
    desktopTrigger: "leverage-margin-bar.tsx:38-46",
    mobile: { kind: "role", role: "button", name: /^Leverage \d+x$/, scope: "trade" },
  },
  {
    id: "trade.leverage.set",
    region: "trade",
    desktopTrigger: "adjust-leverage-panel.tsx:52-76",
    mobile: { kind: "role", role: "slider", name: "Leverage", scope: "overlay" },
  },
  {
    id: "trade.order-type",
    region: "trade",
    desktopTrigger: "order-form-fields.tsx:154-173",
    mobile: { kind: "role", role: "button", name: /^Order type: /, scope: "trade" },
  },
  {
    id: "trade.side",
    region: "trade",
    desktopTrigger: "order-form-fields.tsx:176-202",
    mobile: { kind: "role", role: "button", name: /^buy/i, scope: "trade" },
  },
  {
    id: "trade.limit-price",
    region: "trade",
    desktopTrigger: "order-form-fields.tsx:204-224",
    mobile: { kind: "role", role: "spinbutton", name: "Price", scope: "trade" },
  },
  {
    id: "trade.size",
    region: "trade",
    desktopTrigger: "order-size-field.tsx:82-121",
    mobile: { kind: "role", role: "spinbutton", name: /^size \(/i, scope: "trade" },
  },
  {
    id: "trade.size-asset",
    region: "trade",
    desktopTrigger: "order-size-field.tsx:90-106",
    mobile: { kind: "role", role: "button", name: /^Size asset:/, scope: "trade" },
  },
  {
    id: "trade.size-slider",
    region: "trade",
    desktopTrigger: "order-size-field.tsx:124-133",
    mobile: { kind: "role", role: "slider", name: "Order size", scope: "trade" },
  },
  {
    id: "trade.size-percent",
    region: "trade",
    desktopTrigger: "order-size-field.tsx:135-143",
    mobile: {
      status: "absent",
      reason:
        "The flat quick order exposes the size slider and non-interactive 0/25/50/75/100 stops; no numeric Size percentage input exists.",
    },
  },
  {
    id: "trade.reduce-only",
    region: "trade",
    desktopTrigger: "order-form-fields.tsx:251-255",
    mobile: { kind: "role", role: "checkbox", name: /reduce only/i, scope: "trade" },
  },
  {
    id: "trade.tp-sl",
    region: "trade",
    desktopTrigger: "order-form-fields.tsx:257-280",
    mobile: { kind: "role", role: "button", name: /^TP\/SL/, scope: "trade" },
  },
  {
    id: "trade.order-value",
    region: "trade",
    desktopTrigger: "order-form-summary.tsx:25-34",
    mobile: { kind: "text", text: /^Order value$/, scope: "trade" },
  },
  {
    id: "trade.margin-required",
    region: "trade",
    desktopTrigger: "order-form-summary.tsx:35-38",
    mobile: { kind: "text", text: /^Margin required$/, scope: "trade" },
  },
  {
    id: "trade.place-order",
    region: "trade",
    desktopTrigger: "order-form-summary.tsx:40-47",
    mobile: { kind: "role", role: "button", name: /^Buy BTC$/, scope: "trade" },
  },
  {
    id: "trade.wallet-prompt",
    region: "trade",
    desktopTrigger: "use-order-form-submit.ts:42-43",
    mobile: { kind: "selector", selector: '[data-testid="wallet-mount"]' },
  },

  // Positions: inline sections sit on the root; History pushes the account page that
  // keeps every desktop tab in one strip, including Positions and Balances.
  {
    id: "positions.tab.balances",
    region: "positions",
    desktopTrigger: "position-management-panels.tsx:43-49",
    mobile: { kind: "role", role: "tab", name: /^balances/i, scope: "account" },
  },
  {
    id: "positions.tab.positions",
    region: "positions",
    desktopTrigger: "position-management-panels.tsx:50-74",
    mobile: { kind: "role", role: "tab", name: /^positions/i, scope: "account" },
  },
  {
    id: "positions.tab.open-orders",
    region: "positions",
    desktopTrigger: "position-management-panels.tsx:75-89",
    mobile: { kind: "role", role: "tab", name: /^open orders/i, scope: "account" },
  },
  {
    id: "positions.tab.twap",
    region: "positions",
    desktopTrigger: "position-management-panels.tsx:90-94",
    mobile: { kind: "role", role: "tab", name: "TWAP", scope: "account" },
  },
  {
    id: "positions.tab.trade-history",
    region: "positions",
    desktopTrigger: "position-management-panels.tsx:95-99",
    mobile: { kind: "role", role: "tab", name: "Trade History", scope: "account" },
  },
  {
    id: "positions.tab.funding-history",
    region: "positions",
    desktopTrigger: "position-management-panels.tsx:100-104",
    mobile: { kind: "role", role: "tab", name: "Funding History", scope: "account" },
  },
  {
    id: "positions.tab.order-history",
    region: "positions",
    desktopTrigger: "position-management-panels.tsx:105-109",
    mobile: { kind: "role", role: "tab", name: "Order History", scope: "account" },
  },
  {
    id: "positions.coin-link",
    region: "positions",
    desktopTrigger: "positions-table.tsx:141-153",
    mobile: { kind: "role", role: "link", name: /BTC/, href: "/trade/BTC", scope: "account" },
  },
  {
    id: "positions.close-market",
    region: "positions",
    desktopTrigger: "positions-table.tsx:186-194",
    mobile: { kind: "role", role: "button", name: "Close Market", scope: "account" },
  },
  {
    id: "positions.close-limit",
    region: "positions",
    desktopTrigger: "positions-table.tsx:195-210",
    mobile: { kind: "role", role: "button", name: "Close Limit", scope: "account" },
  },
  {
    id: "positions.close-limit.mid",
    region: "positions",
    desktopTrigger: "close-limit-modal.tsx:107-118",
    mobile: { kind: "role", role: "button", name: "Mid", scope: "overlay" },
  },
  {
    id: "positions.close-limit.slider",
    region: "positions",
    desktopTrigger: "close-limit-modal.tsx:134-141",
    mobile: { kind: "role", role: "slider", name: "", scope: "overlay" },
  },
  {
    id: "positions.close-limit.confirm",
    region: "positions",
    desktopTrigger: "close-limit-modal.tsx:159-166",
    mobile: { kind: "role", role: "button", name: /close position/i, scope: "overlay" },
  },
  {
    id: "positions.tp-sl-values",
    region: "positions",
    desktopTrigger: "positions-table.tsx:32-42",
    mobile: { kind: "text", text: /^TP\b/, scope: "account" },
  },
  {
    id: "positions.cancel",
    region: "positions",
    desktopTrigger: "open-orders-table.tsx:64-79",
    mobile: { kind: "role", role: "button", name: "Cancel", scope: "account" },
  },
  {
    id: "positions.cancel-all",
    region: "positions",
    desktopTrigger: "open-orders-table.tsx:133-145",
    mobile: { kind: "role", role: "button", name: "Cancel All", scope: "account" },
  },
  {
    id: "positions.history-pagination",
    region: "positions",
    desktopTrigger: "position-tabs.tsx:35-43",
    mobile: { kind: "role", role: "button", name: "Previous page", scope: "account" },
  },
  {
    id: "positions.gate.sign-in",
    region: "positions",
    desktopTrigger: "position-management.tsx:57-80",
    mobile: { kind: "role", role: "button", name: "Sign In" },
  },
  {
    id: "positions.gate.connect-wallet",
    region: "positions",
    desktopTrigger: "position-management.tsx:198-204",
    mobile: { kind: "role", role: "button", name: "Connect Wallet" },
  },
  {
    id: "positions.balances",
    region: "positions",
    desktopTrigger: "balance-table.tsx:9-16",
    mobile: { kind: "text", text: /available/i, scope: "account" },
  },
  {
    id: "positions.account-summary",
    region: "positions",
    desktopTrigger: "unified-account-summary.tsx:74-105",
    mobile: { kind: "text", text: "Portfolio Value", scope: "account" },
  },

  // Explicit non-parity decisions. Reasons are asserted, not narrated.
  {
    id: "layout.drag-resize",
    region: "header",
    desktopTrigger: "dashboard-grid.tsx:38-59",
    mobile: {
      status: "n/a",
      reason:
        "Wide-desktop dashboard drag/resize is a canvas editor; mobile is one linear scroll by design.",
    },
  },
  {
    id: "positions.tp-sl-view-modal",
    region: "positions",
    desktopTrigger: "open-orders-table.tsx:84-97",
    mobile: {
      status: "dead",
      reason:
        "TpSlViewModal is wired to onViewTpSl, but OpenOrdersTable never calls onViewTpSl: no desktop trigger exists.",
    },
  },
  {
    id: "positions.add-margin",
    region: "positions",
    desktopTrigger: "positions-table.tsx:183-213",
    mobile: {
      status: "absent",
      reason: "Desktop position actions are Market and Limit only; no add-margin control exists.",
    },
  },
  {
    id: "positions.remove-margin",
    region: "positions",
    desktopTrigger: "positions-table.tsx:183-213",
    mobile: {
      status: "absent",
      reason:
        "Desktop position actions are Market and Limit only; no remove-margin control exists.",
    },
  },
  {
    id: "positions.twap-entry",
    region: "positions",
    desktopTrigger: "twap-content.tsx:23-27",
    mobile: {
      status: "absent",
      reason: "TwapContent is a backend-less scaffold: empty tables with no create entry.",
    },
  },
  {
    id: "trade.order-confirmation",
    region: "trade",
    desktopTrigger: "use-order-form-submit.ts:56-115",
    mobile: {
      status: "absent",
      reason: "Place Order submits immediately; no confirmation step exists on desktop.",
    },
  },
  {
    id: "trade.size-percent-presets",
    region: "trade",
    desktopTrigger: "order-size-field.tsx:123-146",
    mobile: {
      status: "absent",
      reason:
        "OrderSizeField has a slider and a numeric percent input only; no 25/50/75/100 presets.",
    },
  },
  {
    id: "book.desktop-mid-price-field",
    region: "book",
    desktopTrigger: "orderbook-depth.tsx:513-521",
    mobile: {
      status: "absent",
      reason:
        "Desktop prints a Spread strip; no desktop mid-price field exists (mobile Mid is presentation).",
    },
  },
  {
    id: "book.depth-aggregation",
    region: "book",
    desktopTrigger: "orderbook-toolbar.tsx:27-58",
    mobile: {
      status: "absent",
      reason:
        "OrderbookToolbar exposes coin and price precision only; no depth aggregation control.",
    },
  },
];

const ROW_BY_ID = new Map(DESKTOP_ACTIONS.map((row) => [row.id, row] as const));
const isStatusRow = (row: DesktopAction): row is DesktopAction & { mobile: StatusExpectation } =>
  "status" in row.mobile;
const isStatusProbe = (probe: Probe | StatusExpectation): probe is StatusExpectation =>
  "status" in probe;

const assertedRows = new Set<string>();

function overlayRoot(): HTMLElement | null {
  const presented = document.querySelectorAll<HTMLElement>("[data-presentation]");
  if (presented.length > 0) return presented.item(presented.length - 1);
  return document.querySelector<HTMLElement>('[role="dialog"]');
}

function scopeRoot(scope: ProbeScope | undefined): HTMLElement | null {
  if (scope === "header") return document.querySelector<HTMLElement>("[data-mobile-top-bar]");
  if (scope === "overlay") return overlayRoot();
  if (scope === "book") {
    const panels = document.querySelectorAll<HTMLElement>("[data-orderbook-panel]");
    return panels.item(panels.length - 1);
  }
  if (scope === "trade") {
    return document.querySelector<HTMLElement>('[data-testid="mobile-quick-order"]');
  }
  if (scope === "account") {
    return document.querySelector<HTMLElement>("[data-mobile-account-detail]");
  }
  if (scope === "pushed") {
    return document.querySelector<HTMLElement>("[data-mobile-scroll-pushed]");
  }
  return document.body;
}

function queryProbe(probe: Probe): HTMLElement | null {
  const root = scopeRoot(probe.scope);
  if (root === null) return null;
  if (probe.kind === "selector") return root.querySelector<HTMLElement>(probe.selector);
  const scoped = within(root);
  if (probe.kind === "text") return scoped.queryAllByText(probe.text)[0] ?? null;
  return scoped.queryAllByRole(probe.role, { name: probe.name })[0] ?? null;
}

function describeProbe(probe: Probe): string {
  if (probe.kind === "selector") return probe.selector;
  if (probe.kind === "text") return String(probe.text);
  return `${probe.role} "${String(probe.name)}"`;
}

function assertMappedRow(id: string): HTMLElement {
  const row = ROW_BY_ID.get(id);
  if (row === undefined) throw new Error(`unknown parity row: ${id}`);
  const mobile = row.mobile;
  if (isStatusProbe(mobile)) throw new Error(`row ${id} is ${mobile.status}, not a mapped control`);
  const element = queryProbe(mobile);
  if (element === null) {
    throw new Error(`missing mobile parity control for ${id}: ${describeProbe(mobile)}`);
  }
  if (mobile.kind === "role" && mobile.href !== undefined) {
    expect(element.getAttribute("href")).toBe(mobile.href);
  }
  assertedRows.add(id);
  return element;
}

const REM_PX = 16;
const noop = (): void => undefined;
const OWN = "0x0000000000000000000000000000000000000001";

const PRICE: MarketPrice = {
  symbol: "BTC",
  quote: {
    price: 100,
    change24h: 1,
    volume24h: 1_000_000,
    openInterest: 1_000_000,
    funding: 0,
    markPx: 100,
    midPx: 100,
    prevDayPx: 99,
  },
  price: 100,
  change24h: 1,
  volume24h: 1_000_000,
  openInterest: 1_000_000,
  funding: 0,
  markPx: 100,
  midPx: 100,
  prevDayPx: 99,
  timestamp: new Date("2026-01-02T00:00:00Z"),
};

const BTC_ASSET = { symbol: "BTC", isSpot: false, price: PRICE } as const;
const SPOT_ASSET = { symbol: "PURR/USDC", isSpot: true, price: PRICE } as const;
const MARKETS = [
  market(),
  market({
    coin: "PURR",
    rawCoin: "PURR/USDC",
    name: "PURR/USDC",
    displaySymbol: "PURR-USDC",
    marketType: "spot",
    evmContract: "0x00000000000000000000000000000000000000aa",
  }),
];

const CANDLES: ChartDataPoint[] = [
  { time: 1_700_000_000, open: 100, high: 101, low: 99, close: 100.25, volume: 1 },
];

const level = (price: number, size: number, total: number): DisplayOrderbookLevel => ({
  price,
  size,
  total,
});

const READY_BOOK: OrderbookData = {
  bids: [level(98, 2, 5), level(97, 1, 3)],
  asks: [level(102, 1.5, 7), level(103, 1, 2)],
  spread: 4,
  spreadPercent: (4 / 98) * 100,
  midPrice: 100,
};

const TRADE_TIME = Date.UTC(2026, 0, 2, 13, 45, 7);
const TRADE_TAPE: TradeTick[] = [
  { px: 123.45, sz: 0.5, time: TRADE_TIME, side: "buy", hash: "0xfeed", tid: 1 },
];

const POSITIONS: PositionRow[] = [
  {
    position: {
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
    },
  },
];

const BASE_ORDER: OpenOrder = {
  coin: "BTC",
  side: "B",
  sz: "0.1",
  limitPx: "0",
  oid: 1,
  timestamp: 1_700_000_000_000,
  origSz: "0.1",
  orderType: "Stop Market",
  triggerCondition: "",
  triggerPx: "90",
  isTrigger: true,
  isPositionTpsl: true,
  reduceOnly: true,
  cloid: null,
};

const OPEN_ORDERS: OpenOrder[] = [
  {
    ...BASE_ORDER,
    oid: 4,
    orderType: "Limit",
    triggerPx: "",
    isTrigger: false,
    isPositionTpsl: false,
    reduceOnly: false,
    limitPx: "62000",
  },
  { ...BASE_ORDER, oid: 2, side: "A", orderType: "Take Profit Market", triggerPx: "105" },
  BASE_ORDER,
];

const CH_DATA = {
  marginSummary: {
    accountValue: "10000",
    totalNtlPos: "0",
    totalRawUsd: "10000",
    totalMarginUsed: "0",
  },
  withdrawable: "10000",
  assetPositions: [],
};

const SPOT_DATA = {
  balances: [
    { coin: "USDC", total: "10000", hold: "0" },
    { coin: "HYPE", total: "5", hold: "0" },
  ],
};

const emptyQuery = () => ({
  data: [],
  isLoading: false,
  isPending: false,
  isError: false,
  refetch: noop,
});

const balanceView = () => ({
  positions: POSITIONS,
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

const overlayConfigs = AVAILABLE_INDICATORS.filter((indicator) => indicator.overlayOnPrice);
const SEED_CONFIG = overlayConfigs.at(-1)!;
const ADD_CONFIG = overlayConfigs[0]!;

const makeActive = (config: (typeof AVAILABLE_INDICATORS)[number]): ActiveIndicator => {
  const params = normalizeIndicatorParams(config);
  return { instanceId: createIndicatorInstanceId(config, params), config, params, visible: true };
};
const ACTIVE_INDICATORS = [makeActive(SEED_CONFIG)];

const EMPTY_REF = { current: null };
const marketWindow = () => ({
  onScroll: noop,
  scrollRef: EMPTY_REF,
  firstRowRef: EMPTY_REF,
  rowHeight: 44,
  range: { start: 0, end: 2, topSpacer: 0, bottomSpacer: 0 },
  resetScroll: noop,
  visibleCoins: [],
});

let ownAddress: string | undefined;
let walletMounts: string[] = [];
let scopes: ModuleStubScope[] = [];
const realFetch = globalThis.fetch;

function WalletMountMarker({ mountKey }: { readonly mountKey: string }) {
  walletMounts.push(mountKey);
  return <div data-testid="wallet-mount" data-mount-key={mountKey} />;
}

function installStubs(): void {
  scopes = [
    stubModule(chartFeedModule, () => ({
      useChartFeed: () => ({
        candles: CANDLES,
        isLoading: false,
        hasMoreCandles: false,
        handleLoadMore: noop,
        markers: [],
        candleError: null,
        retryCandles: noop,
      }),
    })),
    stubModule(chartEngineModule, () => ({
      useChartEngine: () => ({ chart: null, candlestickSeries: null, volumeSeries: null }),
    })),
    stubModule(indicatorsModule, () => ({
      useIndicators: () => ({
        activeIndicators: ACTIVE_INDICATORS,
        indicatorData: new Map(),
        handleAddIndicator: noop,
        handleRemoveIndicator: noop,
        handleResetAll: noop,
        hasActiveOverlays: true,
      }),
    })),
    stubModule(metaModule, () => ({
      useHyperliquidMeta: () => ({
        meta: [],
        state: { status: "ready" as const, data: [], stale: false },
        refetch: noop,
        isLoading: false,
        error: null,
        getPrecision: () => ({ pxDecimals: 2, szDecimals: 4, maxLeverage: 50 }),
        getAssetIndex: () => 0,
        precisionMap: new Map(),
      }),
    })),
    stubModule(previewModule, () => ({ usePricePreview: () => null })),
    stubModule(alertLevelsModule, () => ({
      useAlertLevels: () => ({ alertLevels: [], alertCount: 0, ruleCount: 0 }),
    })),
    stubModule(orderbookHookModule, () => ({
      useHyperliquidOrderbook: () => ({ orderbook: READY_BOOK, error: null, retry: noop }),
    })),
    stubModule(wsModule, () => ({
      useHyperliquidWs: () => ({ isConnected: false, subscription: null }),
    })),
    stubModule(tradeListModule, () => ({
      useTradeList: () => ({
        data: { assets: MARKETS },
        state: { status: "ready" as const, data: { assets: MARKETS }, stale: false },
        refetch: noop,
        error: null,
        dataUpdatedAt: 1,
      }),
    })),
    stubModule(liveAssetCtxModule, () => ({ useLiveAssetCtx: () => undefined })),
    stubModule(allMidsModule, () => ({
      useLiveMidPrice: () => PRICE.price,
      reportAllMidsError: noop,
    })),
    stubModule(annotationModule, () => ({
      useTradeAnnotation: () => ({
        data: { displayName: "Bitcoin", description: "Bitcoin perpetual" },
      }),
    })),
    stubModule(logoModule, () => ({ useHyperliquidSymbolLogo: () => ({ data: null }) })),
    stubModule(visibleAssetCtxModule, () => ({ useVisibleAssetCtx: () => undefined })),
    stubModule(visibleCoinWindowModule, () => ({ useVisibleCoinWindow: marketWindow })),
    stubModule(fundingCountdownModule, () => ({
      useNextFundingTime: () => null,
      useFundingCountdown: () => "--:--:--",
    })),
    stubModule(effectiveAddressModule, () => ({
      useOwnAddress: () => ownAddress,
      useWhaleAddress: () => undefined,
      useIsSigningDisabled: () => ownAddress === undefined,
    })),
    stubModule(dataModule, () => ({
      usePositionManagementData: () => ({
        readOnly: false,
        signingDisabled: ownAddress === undefined,
        positions: POSITIONS,
        isChLoading: false,
        isChError: false,
        retryPositions: noop,
        openOrdersCount: OPEN_ORDERS.length,
        isOoLoading: false,
        tabCounts: { balances: 2, positions: 1, openOrders: OPEN_ORDERS.length },
      }),
    })),
    stubModule(actionsModule, () => ({
      usePositionActions: () => ({
        handleCancelOrder: noop,
        handleCancelAllConfirm: () => true,
        handleCloseMarket: noop,
        submitCloseLimit: () => true,
        isCancelPending: false,
        isPlacePending: false,
      }),
    })),
    stubModule(balancesModule, () => ({
      useUserBalances: balanceView,
      useWhaleBalances: balanceView,
    })),
    stubModule(userDataModule, () => ({
      useClearinghouseState: () => ({ ...emptyQuery(), data: CH_DATA }),
      useSpotClearinghouseState: () => ({ ...emptyQuery(), data: SPOT_DATA }),
      useOpenOrders: () => ({ ...emptyQuery(), data: OPEN_ORDERS }),
      useHistoricalOrders: emptyQuery,
      useUserFills: emptyQuery,
    })),
    stubModule(portfolioModule, () => ({
      useWhaleClearinghouseState: emptyQuery,
      useWhaleSpotClearinghouseState: emptyQuery,
      useWhaleOpenOrders: () => ({ ...emptyQuery(), data: OPEN_ORDERS }),
      useWhaleFills: emptyQuery,
      useWhaleFunding: emptyQuery,
      useWhaleHistoricalOrders: emptyQuery,
    })),
    stubModule(userFundingModule, () => ({ useUserFunding: emptyQuery })),
    stubModule(sidePanelModule, () => ({
      useCoinContextPanel: () => ({ activeCoin: null, openCoin: noop, close: noop }),
    })),
    stubModule(connectWalletModule, () => ({ ConnectWalletMount: WalletMountMarker })),
    stubModule(placeOrderModule, () => ({
      usePlaceOrder: () => ({ mutate: noop, isPending: false }),
    })),
    stubModule(adjustLeverageMutationModule, () => ({
      useAdjustLeverageMutation: () => ({ isPending: false, confirm: noop }),
    })),
    stubModule(marginModeMutationModule, () => ({
      useMarginModeMutation: () => ({ isPending: false, confirm: noop }),
    })),
  ];
}

type MobileAssetDetailProps = {
  readonly symbol?: string;
  readonly asset?: {
    readonly symbol: string;
    readonly isSpot: boolean;
    readonly price: MarketPrice;
  };
  readonly priceError?: boolean;
  readonly onRetryPrice?: () => void;
};

const MobileAssetDetailView = MobileAssetDetail as unknown as ComponentType<MobileAssetDetailProps>;

type View = ReturnType<typeof renderDom>;

function renderAssetDetail(
  overrides: Partial<MobileAssetDetailProps> = {},
  entry = "/trade/BTC",
  shell = false,
): View {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const props: MobileAssetDetailProps = {
    symbol: "BTC",
    asset: BTC_ASSET,
    onRetryPrice: noop,
    ...overrides,
  };
  const routes = (
    <Routes>
      <Route path="/trade/:symbol" element={<MobileAssetDetailView {...props} />} />
      <Route path="/trade/:base/:quote" element={<MobileAssetDetailView {...props} />} />
      <Route path="*" element={<MobileAssetDetailView {...props} />} />
    </Routes>
  );
  return renderDom(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        {shell ? <MobileShell>{routes}</MobileShell> : routes}
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function renderPushed(view: "account" | "book" | "chart" | "market" | "picker"): View {
  return renderAssetDetail({}, `/trade/BTC?view=${view}`);
}

const mobileShell = (view: View): HTMLElement => {
  const shell = view.container.querySelector<HTMLElement>('[data-shell="mobile"]');
  if (shell === null) throw new Error("missing mobile shell");
  return shell;
};

const primaryNav = (view: View): HTMLElement =>
  within(mobileShell(view)).getByRole("navigation", { name: "Primary" });

const mobileNav = (view: View): HTMLElement => {
  const nav = view.container.querySelector<HTMLElement>("[data-mobile-nav]");
  if (nav === null) throw new Error("missing mobile bottom nav");
  return nav;
};

const controlLabel = (control: Element): string =>
  (control.getAttribute("aria-label") ?? control.textContent ?? "").replaceAll(/\s+/g, " ").trim();

const chartToolbarSignature = (): string[] =>
  Array.from(
    document.querySelectorAll<HTMLElement>(
      "[data-mobile-chart-toolbar] button, [data-mobile-chart-toolbar] select",
    ),
    (control) =>
      `${control.tagName}:${controlLabel(control)}:${control.getAttribute("aria-pressed") ?? ""}`,
  );

async function openOverlay(trigger: HTMLElement): Promise<HTMLElement> {
  fireEvent.click(trigger);
  return waitFor(() => within(document.body).getByRole("dialog"));
}

function closeOverlay(): void {
  const root = overlayRoot();
  if (root === null) return;
  const close = within(root).queryAllByRole("button", { name: "Close" })[0];
  if (close === undefined) fireEvent.keyDown(root, { key: "Escape" });
  else fireEvent.click(close);
}

const escapeRegExp = (value: string): string => value.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");

function setViewport(widthRem: number): void {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: widthRem * REM_PX,
  });
}

function mediaMatches(query: string): boolean {
  const bound = /(min|max)-width:\s*([\d.]+)(rem|px)?/.exec(query);
  if (bound === null) return false;
  const amount = Number(bound[2]);
  const boundPx = bound[3] === "rem" ? amount * REM_PX : amount;
  return bound[1] === "min" ? window.innerWidth >= boundPx : window.innerWidth <= boundPx;
}

function createMediaQueryList(media: string): MediaQueryList {
  return {
    media,
    matches: mediaMatches(media),
    onchange: null,
    addEventListener: noop,
    removeEventListener: noop,
    addListener: noop,
    removeListener: noop,
    dispatchEvent: () => false,
  } as unknown as MediaQueryList;
}

let restoreWindow = (): void => {};

beforeEach(() => {
  const innerWidth = Object.getOwnPropertyDescriptor(window, "innerWidth");
  const matchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
  restoreWindow = () => {
    if (innerWidth === undefined) Reflect.deleteProperty(window, "innerWidth");
    else Object.defineProperty(window, "innerWidth", innerWidth);
    if (matchMedia === undefined) Reflect.deleteProperty(window, "matchMedia");
    else Object.defineProperty(window, "matchMedia", matchMedia);
  };

  setViewport(30);
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: createMediaQueryList,
  });

  ownAddress = OWN;
  walletMounts = [];
  document.body.style.overflow = "";
  useAuthStore.setState({ token: "test-token", isAuthenticated: true });
  useAppStore.setState({ connectWalletOpen: {} });
  useMarketDataStore.setState({
    allMids: { BTC: PRICE.price, "PURR/USDC": 1 },
    trades: { BTC: TRADE_TAPE },
  });
  useTradeUIStore.setState({ nSigFigs: DEFAULT_SIG_FIGS, orderbookView: "book" });
  stubFetch({});
  installStubs();
});

afterEach(() => {
  cleanup();
  for (const scope of scopes.splice(0)) scope.restore();
  document.querySelector("#overlay-root")?.replaceChildren();
  document.body.style.overflow = "";
  globalThis.fetch = realFetch;
  useAuthStore.setState({ token: null, isAuthenticated: false });
  useMarketDataStore.setState({ allMids: {}, trades: {} });
  restoreWindow();
});

afterAll(() => {
  const mapped = DESKTOP_ACTIONS.filter((row) => !isStatusRow(row))
    .map((row) => row.id)
    .sort();
  expect([...assertedRows].sort()).toEqual(mapped);
});

describe("desktop action parity matrix", () => {
  test("every row is mapped and every id is unique", () => {
    for (const row of DESKTOP_ACTIONS) {
      expect(row.mobile).toBeDefined();
      expect(row.desktopTrigger).toMatch(/\.tsx?:\d+/);
    }
    expect(new Set(DESKTOP_ACTIONS.map((row) => row.id)).size).toBe(DESKTOP_ACTIONS.length);
    expect(
      DESKTOP_ACTIONS.map((row) => ("status" in row.mobile ? row.mobile.status : null)),
    ).not.toContain("unmapped");
    expect([...new Set(DESKTOP_ACTIONS.map((row) => row.region))].sort()).toEqual([
      "book",
      "chart",
      "header",
      "positions",
      "trade",
    ]);
  });

  test("declares the N/A, dead and absent set exactly", () => {
    const idsWith = (status: Status): string[] =>
      DESKTOP_ACTIONS.filter((row) => isStatusRow(row) && row.mobile.status === status)
        .map((row) => row.id)
        .sort();

    expect(idsWith("n/a")).toEqual(["layout.drag-resize"]);
    expect(idsWith("dead")).toEqual(["positions.tp-sl-view-modal"]);
    expect(idsWith("absent")).toEqual([
      "book.coin-denomination",
      "book.depth-aggregation",
      "book.desktop-mid-price-field",
      "book.mark-price",
      "positions.add-margin",
      "positions.remove-margin",
      "positions.twap-entry",
      "trade.order-confirmation",
      "trade.size-percent",
      "trade.size-percent-presets",
    ]);
  });

  test("every status row carries a reason", () => {
    for (const row of DESKTOP_ACTIONS.filter(isStatusRow)) {
      expect(row.mobile.reason.length).toBeGreaterThan(20);
    }
  });
});

describe("flat trade root", () => {
  test("renders one screen with no section tabs and the 4/6 book and quick-order split", () => {
    const view = renderAssetDetail();

    expect(view.getByTestId("mobile-trade-screen").dataset.mode).toBe("unified");
    expect(view.queryAllByRole("tablist")).toHaveLength(0);

    const split = document.querySelector<HTMLElement>("[data-trade-split]");
    expect(split).not.toBeNull();
    expect(split!.querySelector("[data-orderbook-panel]")).not.toBeNull();
    expect(split!.contains(view.getByTestId("mobile-quick-order"))).toBe(true);
    expect(split!.contains(document.querySelector("[data-mobile-chart]"))).toBe(false);
    expect(document.querySelector('[data-orderbook-panel][data-layout="compact"]')).not.toBeNull();
    expect(document.querySelector('[data-orderbook-panel][data-layout="symmetric"]')).toBeNull();

    expect(document.querySelector("[data-mobile-chart]")).not.toBeNull();
    expect(document.querySelector("[data-chart-price-block]")).toBeNull();
    expect(document.querySelector("[data-account-chips]")).toBeNull();
    expect(document.querySelector("[data-account-sections]")).not.toBeNull();
    for (const label of ["Open Orders", "Assets", "Info"]) {
      expect(view.getByRole("heading", { name: new RegExp(`^${label}`) })).toBeDefined();
    }
    expect(view.getByRole("button", { name: "History" })).toBeDefined();
    expect(view.queryByTestId("chart-focus-quick-bar")).toBeNull();

    // The compact book prints the last price only; the seeded trade is a buy, so it reads up.
    const lastPrice = assertMappedRow("book.last-price");
    expect(lastPrice.textContent).toBe("100.00");
    expect(lastPrice.className).toContain("text-trade-up");
    expect(lastPrice.className).toContain("tabular-nums");
    expect(document.querySelector("[data-orderbook-mark]")).toBeNull();
  });
});

describe("header parity", () => {
  test("the root header pushes the market picker page with search, category, sort and select", async () => {
    const view = renderAssetDetail();
    fireEvent.click(assertMappedRow("header.market-picker.open"));

    await waitFor(() => {
      expect(document.querySelector("[data-mobile-market-picker-page]")).not.toBeNull();
    });
    expect(view.getByTestId("mobile-trade-screen").dataset.mode).toBe("picker");
    assertMappedRow("header.market-picker.search");
    assertMappedRow("header.market-picker.category");
    const sort = assertMappedRow("header.market-picker.sort");
    expect(sort.getAttribute("aria-haspopup")).toBe("dialog");
    assertMappedRow("header.market-picker.select");
  });

  test("the flat header keeps only the two round actions", () => {
    renderAssetDetail();
    const header = document.querySelector<HTMLElement>("[data-mobile-top-bar]");
    expect(header).not.toBeNull();
    const scoped = within(header!);

    for (const name of ["Indicators", "Chart detail"]) {
      scoped.getByRole("button", { name });
    }
    expect(scoped.queryByRole("button", { name: "More" })).toBeNull();
    expect(scoped.queryByRole("button", { name: /stats/i })).toBeNull();
  });

  test("a price failure keeps the retry entry", () => {
    renderAssetDetail({ priceError: true });
    assertMappedRow("header.price-retry");
  });

  test("a spot market keeps its contract link on the pushed market info page", () => {
    renderAssetDetail({ symbol: "PURR/USDC", asset: SPOT_ASSET }, "/trade/PURR/USDC?view=market");
    assertMappedRow("header.spot-contract-link");
  });
});

describe("chart parity", () => {
  test("the root chart card carries the chart-view toolbar, gestures and indicators", async () => {
    renderAssetDetail();

    const chart = document.querySelector<HTMLElement>("[data-mobile-chart]");
    expect(chart).not.toBeNull();
    expect(chart!.dataset.chartMode).toBe("root");
    expect(chart!.dataset.chartHeight).toBe("standard");

    const toolbar = document.querySelector<HTMLElement>("[data-mobile-chart-toolbar]");
    expect(toolbar).not.toBeNull();
    expect(within(toolbar!).getByRole("group", { name: "Chart interval" })).not.toBeNull();
    expect(within(toolbar!).getByRole("button", { name: "Volume" })).not.toBeNull();
    assertMappedRow("chart.timeframe-presets");
    const moreIntervals = assertMappedRow("chart.more-timeframes");
    expect(moreIntervals.getAttribute("aria-haspopup")).toBe("dialog");
    assertMappedRow("chart.price-click-alert");
    assertMappedRow("chart.tap-inspect-ohlc");
    assertMappedRow("chart.zoom-pan");
    assertMappedRow("chart.load-older-candles");

    const indicators = assertMappedRow("chart.indicators.open");
    const sheet = await openOverlay(indicators);

    fireEvent.click(within(sheet).getAllByRole("button", { name: /^active/i })[0]!);
    fireEvent.click(
      within(sheet).getAllByRole("button", {
        name: new RegExp(`^${escapeRegExp(SEED_CONFIG.name)}`),
      })[0]!,
    );
    assertMappedRow("chart.indicators.update");
    assertMappedRow("chart.indicators.delete");

    fireEvent.click(within(sheet).getByRole("button", { name: "Back to indicators" }));
    fireEvent.click(within(sheet).getAllByRole("button", { name: /^overlays/i })[0]!);
    fireEvent.click(
      within(sheet).getAllByRole("button", {
        name: new RegExp(`^${escapeRegExp(ADD_CONFIG.name)}`),
      })[0]!,
    );
    assertMappedRow("chart.indicators.add");
  });

  test("the chart view renders the same toolbar over the one chart", () => {
    const root = renderAssetDetail();
    const rootToolbar = chartToolbarSignature();

    const rootChart = document.querySelector<HTMLElement>("[data-mobile-chart]")!;
    const surface = rootChart.querySelector("[data-chart-tap-surface]")!;
    fireEvent.pointerDown(surface, { pointerId: 1, button: 0, clientX: 120, clientY: 140 });
    fireEvent.pointerUp(surface, { pointerId: 1, button: 0, clientX: 120, clientY: 140 });

    expect(root.getByTestId("mobile-trade-screen").dataset.mode).toBe("unified");
    expect(document.querySelector<HTMLElement>("[data-mobile-chart]")!.dataset.chartMode).toBe(
      "root",
    );
    expect(rootToolbar.length).toBeGreaterThan(0);

    cleanup();
    renderPushed("chart");

    const chartView = document.querySelector<HTMLElement>("[data-mobile-chart]")!;
    expect(chartView.dataset.chartMode).toBe("detail");
    expect(chartView.dataset.chartHeight).toBe("focus");
    expect(chartToolbarSignature()).toEqual(rootToolbar);
    expect(document.querySelectorAll("[data-mobile-chart]")).toHaveLength(1);
  });

  test("the pushed chart detail carries alerts, reset, fullscreen and more intervals", () => {
    renderPushed("chart");

    assertMappedRow("chart.more-timeframes");
    assertMappedRow("chart.alerts");
    assertMappedRow("chart.reset-overlays");
    assertMappedRow("chart.fullscreen");
  });

  test("chart state replaces the route without remounting or duplicating the chart", async () => {
    const view = renderAssetDetail({}, "/trade/BTC", true);
    const chart = (): HTMLElement | null =>
      document.querySelector<HTMLElement>("[data-mobile-chart]");
    const nav = mobileNav(view);
    expect(chart()).not.toBeNull();
    expect(chart()!.dataset.chartMode).toBe("root");
    expect(chart()!.dataset.chartHeight).toBe("standard");
    expect(document.querySelectorAll("[data-mobile-chart]")).toHaveLength(1);
    expect(nav.hasAttribute("hidden")).toBe(false);

    fireEvent.click(view.getByRole("button", { name: "Chart detail" }));

    expect(view.getByTestId("mobile-trade-screen").dataset.mode).toBe("focus");
    expect(chart()!.dataset.chartHeight).toBe("focus");
    expect(document.querySelectorAll("[data-mobile-chart]")).toHaveLength(1);
    expect(view.queryByTestId("chart-focus-quick-bar")).toBeNull();
    expect(nav.hasAttribute("hidden")).toBe(true);

    const chartBook = document.querySelector<HTMLElement>(
      '[data-orderbook-panel][data-layout="symmetric"]',
    );
    expect(chartBook).not.toBeNull();
    const row = chartBook!.querySelector<HTMLElement>(
      '[data-orderbook-row][data-price]:not([data-price="0"])',
    );
    expect(row).not.toBeNull();
    fireEvent.click(row!);
    await waitFor(() => {
      expect(within(document.body).getByRole("dialog", { name: "Order Entry" })).toBeDefined();
    });
    closeOverlay();

    fireEvent.click(view.getByRole("button", { name: /^back$/i }));

    expect(view.getByTestId("mobile-trade-screen").dataset.mode).toBe("unified");
    expect(chart()!.dataset.chartMode).toBe("root");
    expect(chart()!.dataset.chartHeight).toBe("standard");
    expect(document.querySelectorAll("[data-mobile-chart]")).toHaveLength(1);
    expect(nav.hasAttribute("hidden")).toBe(false);
  });
});

describe("book parity", () => {
  test("the root footer opens the compact book detail without opening a dialog", async () => {
    const view = renderAssetDetail();
    const compact = document.querySelector<HTMLElement>(
      '[data-orderbook-panel][data-layout="compact"]',
    );
    expect(compact).not.toBeNull();
    expect(compact!.dataset.variant).toBe("flat");
    expect(compact!.querySelectorAll("[data-orderbook-mark]")).toHaveLength(0);
    expect(compact!.querySelectorAll("[data-orderbook-last]")).toHaveLength(1);
    expect(compact!.querySelectorAll('[data-book-side="ask"] [data-orderbook-row]').length).toBe(2);
    expect(compact!.querySelectorAll('[data-book-side="bid"] [data-orderbook-row]').length).toBe(2);

    const precision = assertMappedRow("book.precision");
    expect(precision.tagName).toBe("BUTTON");
    expect(precision.getAttribute("aria-haspopup")).toBe("dialog");
    expect(document.querySelector('[data-presentation="sheet"]')).toBeNull();
    expect(document.querySelector('[role="menu"]')).toBeNull();

    fireEvent.click(compact!.querySelector("[data-orderbook-open-view]")!);

    await waitFor(() => {
      expect(
        document.querySelector('[data-mobile-scroll-pushed][data-view="book"]'),
      ).not.toBeNull();
    });
    expect(view.getByTestId("mobile-trade-screen").dataset.mode).toBe("book");
    expect(document.querySelectorAll("[data-mobile-scroll]")[0]?.hasAttribute("hidden")).toBe(true);
  });

  test("the pushed book detail keeps the view switch, row sheet and symmetric rows without last/mark", async () => {
    renderPushed("book");

    const detail = document.querySelector<HTMLElement>(
      '[data-orderbook-panel][data-layout="detail"]',
    );
    expect(detail).not.toBeNull();
    expect(within(detail!).queryByRole("combobox", { name: "Aggregation" })).toBeNull();
    expect(within(detail!).queryByRole("combobox", { name: "Price precision" })).toBeNull();
    expect(detail!.querySelector("[data-orderbook-pair]")).not.toBeNull();
    expect(detail!.querySelector("[data-orderbook-ratio]")).not.toBeNull();
    expect(detail!.querySelector("[data-orderbook-price]")).toBeNull();
    expect(detail!.querySelector("[data-orderbook-last]")).toBeNull();
    expect(detail!.querySelector("[data-orderbook-mark]")).toBeNull();

    assertMappedRow("book.view-switch");
    const row = assertMappedRow("book.row-detail");

    fireEvent.click(row);
    await waitFor(() => expect(within(document.body).getByRole("dialog")).toBeDefined());
    closeOverlay();

    fireEvent.click(assertMappedRow("book.view-switch"));
    assertMappedRow("book.trade-tx-link");
  });
});

describe("trade parity", () => {
  test("compact quick order exposes type, side, sizing, summary, place and wallet entries", () => {
    const view = renderAssetDetail();
    const quick = within(view.getByTestId("mobile-quick-order"));

    assertMappedRow("trade.margin-mode.open");
    assertMappedRow("trade.order-type");
    assertMappedRow("trade.side");
    assertMappedRow("trade.size");
    assertMappedRow("trade.size-asset");
    assertMappedRow("trade.size-slider");
    assertMappedRow("trade.order-value");
    assertMappedRow("trade.margin-required");
    assertMappedRow("trade.place-order");
    assertMappedRow("trade.wallet-prompt");
    expect(walletMounts).toContain(CONNECT_WALLET_KEYS.tradeOrderForm);

    const orderType = assertMappedRow("trade.order-type");
    expect(orderType.dataset.slot).toBe("picker-trigger");
    expect(orderType.getAttribute("aria-haspopup")).toBe("dialog");
    expect(orderType.getAttribute("aria-expanded")).toBe("false");
    expect(orderType.getAttribute("aria-label")).toBe("Order type: Market");

    fireEvent.click(orderType);
    const typeSheet = view.getByRole("dialog", { name: "Order type" });
    const typeGroup = within(typeSheet).getByRole("radiogroup", { name: "Order type" });
    const typeRadios = within(typeGroup).getAllByRole("radio") as HTMLInputElement[];
    expect(typeRadios.every((radio) => radio.type === "radio")).toBe(true);
    expect(
      typeRadios.map((radio) => radio.closest('[data-slot="choice-card"]')?.textContent),
    ).toEqual(["Market", "Limit"]);
    expect(
      (within(typeGroup).getByRole("radio", { name: "Market" }) as HTMLInputElement).checked,
    ).toBe(true);
    expect(typeGroup.querySelector('[data-slot="choice-card-check"]')).toBeNull();
    fireEvent.click(within(typeGroup).getByRole("radio", { name: "Limit" }));
    expect(orderType.getAttribute("aria-label")).toBe("Order type: Limit");
    expect(orderType.getAttribute("aria-expanded")).toBe("false");
    expect(view.queryByRole("menu") === null).toBe(true);
    expect(quick.queryByRole("radiogroup", { name: "Order type" }) === null).toBe(true);
    expect(quick.queryByRole("listbox") === null).toBe(true);
    assertMappedRow("trade.limit-price");
    expect((quick.getByLabelText("Price") as HTMLInputElement).disabled).toBe(false);
    expect(assertMappedRow("trade.size-asset").getAttribute("aria-haspopup")).toBe("dialog");

    fireEvent.click(quick.getByRole("button", { name: /^Sell/ }));
    fireEvent.change(quick.getByLabelText("Price"), { target: { value: "120" } });
    fireEvent.change(quick.getByLabelText(/^Size \(/), { target: { value: "240" } });

    expect(quick.getByRole("button", { name: /^Sell$/ }).getAttribute("aria-pressed")).toBe("true");
    expect((quick.getByLabelText("Price") as HTMLInputElement).value).toBe("120");
    expect((quick.getByLabelText(/^Size \(/) as HTMLInputElement).value).toBe("240");
  });

  test("Reduce Only stays inline while the TP/SL chip opens its sheet", async () => {
    const view = renderAssetDetail();
    const quick = within(view.getByTestId("mobile-quick-order"));

    expect(quick.queryByRole("button", { name: /^Risk/ })).toBeNull();
    expect(quick.queryByRole("button", { name: /risk/i })).toBeNull();
    const reduceOnly = assertMappedRow("trade.reduce-only");
    expect(reduceOnly.tagName).toBe("BUTTON");
    expect(reduceOnly.getAttribute("aria-checked")).toBe("false");
    const trigger = assertMappedRow("trade.tp-sl");
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.textContent ?? "").toContain("TP/SL");
    expect(trigger.textContent ?? "").not.toContain("Off");
    expect(quick.queryByRole("checkbox", { name: /take profit/i }) === null).toBe(true);
    expect(quick.queryByLabelText("Take profit price") === null).toBe(true);
    expect(quick.queryByLabelText("Stop loss price") === null).toBe(true);

    fireEvent.click(reduceOnly);
    expect(reduceOnly.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(trigger);
    expect(reduceOnly.getAttribute("aria-checked")).toBe("false");

    const sheet = await waitFor(() => {
      const element = document.querySelector<HTMLElement>('[data-sheet="tp-sl"]');
      if (element === null) throw new Error("TP/SL sheet did not open");
      return element;
    });
    expect(sheet.dataset.presentation).toBe("sheet");
    expect(sheet.dataset.detent).toBe("medium");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(sheet.querySelector("[data-sheet-footer]")).toBeNull();
    expect(within(sheet).queryByRole("button", { name: /^close$/i })).toBeNull();
    expect(sheet.querySelector('[data-slot="sheet-header-close"]')).toBeNull();
    expect(sheet.querySelector("[data-sheet-drag-handle]")).not.toBeNull();

    const tpSl = within(sheet);
    tpSl.getByRole("heading", { name: "Take Profit / Stop Loss" });
    fireEvent.change(tpSl.getByLabelText("Take profit price"), { target: { value: "110" } });

    fireEvent.keyDown(sheet, { key: "Escape" });
    expect(document.querySelector('[data-sheet="tp-sl"]')).toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.textContent ?? "").toContain("TP");
  });

  test("margin mode and leverage open as separate sheets one at a time", async () => {
    renderAssetDetail();

    fireEvent.click(assertMappedRow("trade.margin-mode.open"));
    const marginSheet = await waitFor(() => {
      const sheet = document.querySelector<HTMLElement>('[data-sheet="margin-mode"]');
      if (sheet === null) throw new Error("margin mode sheet did not open");
      return sheet;
    });
    expect(marginSheet.dataset.detent).toBe("compact");
    expect(document.querySelector('[data-sheet="leverage"]')).toBeNull();
    fireEvent.click(assertMappedRow("trade.margin-mode.choose"));
    assertMappedRow("trade.margin-mode.confirm");
    closeOverlay();

    fireEvent.click(assertMappedRow("trade.leverage.open"));
    const leverageSheet = await waitFor(() => {
      const sheet = document.querySelector<HTMLElement>('[data-sheet="leverage"]');
      if (sheet === null) throw new Error("leverage sheet did not open");
      return sheet;
    });
    expect(leverageSheet.dataset.detent).toBe("medium");
    expect(document.querySelector('[data-sheet="margin-mode"]')).toBeNull();
    assertMappedRow("trade.leverage.set");
    closeOverlay();
  });
});

describe("positions parity", () => {
  test("inline sections push the account page from History", async () => {
    const view = renderAssetDetail();

    const inline = view.container.querySelector<HTMLElement>("[data-account-sections]");
    expect(inline).not.toBeNull();
    expect(view.container.querySelector("[data-account-chips]")).toBeNull();
    expect(within(inline!).getByRole("heading", { name: /^Open Orders/ })).toBeDefined();
    expect(within(inline!).getByRole("heading", { name: /^Assets/ })).toBeDefined();
    expect(within(inline!).getByRole("heading", { name: /^Info/ })).toBeDefined();
    expect(within(inline!).getByText("Portfolio Value")).toBeDefined();

    fireEvent.click(within(inline!).getByRole("button", { name: "History" }));

    await waitFor(() => {
      expect(document.querySelector("[data-mobile-account-detail]")).not.toBeNull();
    });
    expect(view.getByTestId("mobile-trade-screen").dataset.mode).toBe("account");
    expect(view.getByRole("tablist", { name: "Account views" })).toBeDefined();
    assertMappedRow("positions.account-summary");
    assertMappedRow("positions.tab.open-orders");
    assertMappedRow("positions.tab.positions");
    assertMappedRow("positions.tab.balances");

    fireEvent.click(assertMappedRow("positions.tab.balances"));
    expect(document.querySelector<HTMLElement>("[data-account-view]")?.dataset.accountView).toBe(
      "balances",
    );
    expect(view.getByText("Balances")).toBeDefined();
    assertMappedRow("positions.balances");
  });

  test("the pushed account lists every remaining desktop tab and keeps history pagination", () => {
    renderPushed("account");

    assertMappedRow("positions.tab.twap");
    assertMappedRow("positions.tab.trade-history");
    assertMappedRow("positions.tab.funding-history");
    assertMappedRow("positions.tab.order-history");

    fireEvent.click(assertMappedRow("positions.tab.trade-history"));
    assertMappedRow("positions.history-pagination");
  });

  test("open orders keep cancel and cancel all", () => {
    renderPushed("account");

    assertMappedRow("positions.cancel");
    assertMappedRow("positions.cancel-all");
  });

  test("position cards keep the desktop close actions, coin link and TP/SL", async () => {
    renderPushed("account");
    fireEvent.click(assertMappedRow("positions.tab.positions"));

    assertMappedRow("positions.coin-link");
    assertMappedRow("positions.tp-sl-values");

    fireEvent.click(assertMappedRow("positions.close-market"));
    const confirm = await waitFor(() =>
      within(document.body).getByRole("dialog", { name: /close btc position/i }),
    );
    expect(within(confirm).queryByRole("button", { name: /^close$/i }) === null).toBe(true);
    fireEvent.click(within(confirm).getByRole("button", { name: "Confirm Close" }));
    await waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());

    const closeLimit = assertMappedRow("positions.close-limit");
    await openOverlay(closeLimit);
    assertMappedRow("positions.close-limit.mid");
    assertMappedRow("positions.close-limit.slider");
    assertMappedRow("positions.close-limit.confirm");
    closeOverlay();
  });

  test("no wallet keeps the inline gate and hides the sections", () => {
    ownAddress = undefined;
    const view = renderAssetDetail();
    const gate = view.container.querySelector<HTMLElement>("[data-account-gate]");
    expect(gate).not.toBeNull();
    expect(within(gate!).getByRole("button", { name: /^connect/i })).toBeDefined();
    expect(view.queryByRole("heading", { name: /^Open Orders/ })).toBeNull();
    assertMappedRow("positions.gate.connect-wallet");
    expect(walletMounts).toContain(CONNECT_WALLET_KEYS.tradePositionManagement);
  });

  test("anonymous keeps the inline sign-in gate", () => {
    useAuthStore.setState({ token: null, isAuthenticated: false });
    const view = renderAssetDetail();
    const gate = view.container.querySelector<HTMLElement>("[data-account-gate]");
    expect(gate).not.toBeNull();
    expect(within(gate!).getByRole("button", { name: /^sign in/i })).toBeDefined();
    expect(view.queryByRole("heading", { name: /^Open Orders/ })).toBeNull();
    assertMappedRow("positions.gate.sign-in");
  });
});

describe("bottom nav parity", () => {
  test("draws four destinations plus a separate menu island", () => {
    const view = renderAssetDetail({}, "/trade/BTC", true);
    const shell = mobileShell(view);
    const main = view.getByRole("main");
    const chromeHeaders = [...shell.querySelectorAll("header")].filter(
      (header) => main.contains(header) === false,
    );
    expect(chromeHeaders).toHaveLength(0);

    const nav = primaryNav(view);
    expect(nav.dataset.mobileNav).toBe("");
    expect(nav.className).toContain("bg-transparent");

    const menu = view.container.querySelector<HTMLElement>("[data-menu-trigger]");
    expect(menu).not.toBeNull();
    expect(nav.contains(menu!)).toBe(false);

    const controls = [...nav.querySelectorAll<HTMLElement>("a[href], button")];
    expect(controls).toHaveLength(4);
    const labels = controls.map(controlLabel);
    expect(labels).toEqual(["Calendar", "Whales", "Portfolio", "Home"]);
    expect(within(nav).getByRole("link", { name: "Home" }).getAttribute("href")).toBe(
      defaultInstrumentPath(),
    );
    expect(menu!.getAttribute("aria-haspopup")).toBe("dialog");
    expect(menu!.getAttribute("aria-label")).toBe("Menu");
  });

  test("the menu island opens the page menu sheet", () => {
    const view = renderAssetDetail({}, "/trade/BTC", true);
    const trigger = view.container.querySelector<HTMLElement>("[data-menu-trigger]");
    expect(trigger).not.toBeNull();
    fireEvent.click(trigger!);

    const sheet = view.getByRole("dialog");
    expect(sheet.getAttribute("aria-label")).toBe("Menu");
    expect(sheet.dataset.sheet).toBe("menu");
    const scrim = view.container.querySelector("[data-overlay-backdrop]");
    expect(scrim).not.toBeNull();
    expect(within(sheet).queryByRole("searchbox")).toBeNull();
    expect(
      [...sheet.querySelectorAll<HTMLElement>("[data-page]")].map((row) => row.dataset.page),
    ).toEqual(["search", "wallet", "/alerts", "/settings"]);
    expect(sheet.querySelectorAll("[data-row-subtitle]")).toHaveLength(4);
    expect(within(sheet).getByText("Search")).toBeDefined();
    expect(within(sheet).getByText("Settings")).toBeDefined();
  });

  test("hides the bottom nav in the chart state and on pushed pages", () => {
    const view = renderAssetDetail({}, "/trade/BTC", true);
    const nav = mobileNav(view);

    expect(nav.hasAttribute("hidden")).toBe(false);
    fireEvent.click(view.getByRole("button", { name: "Chart detail" }));
    expect(view.getByTestId("mobile-trade-screen").dataset.mode).toBe("focus");
    expect(nav.hasAttribute("hidden")).toBe(true);

    fireEvent.click(view.getByRole("button", { name: /^back$/i }));
    expect(view.getByTestId("mobile-trade-screen").dataset.mode).toBe("unified");
    expect(nav.hasAttribute("hidden")).toBe(false);

    fireEvent.click(view.container.querySelector<HTMLElement>("[data-menu-trigger]")!);
    expect(view.getByRole("dialog")).not.toBeNull();
    expect(view.container.contains(nav)).toBe(true);
    expect(nav.hasAttribute("hidden")).toBe(false);
  });

  test("the pushed account hides the bottom nav until back", () => {
    const view = renderAssetDetail({}, "/trade/BTC?view=account", true);
    const nav = mobileNav(view);

    expect(nav.hasAttribute("hidden")).toBe(true);
    expect(view.getByRole("button", { name: /^back$/i })).toBeDefined();

    fireEvent.click(view.getByRole("button", { name: /^back$/i }));
    expect(view.getByTestId("mobile-trade-screen").dataset.mode).toBe("unified");
    expect(nav.hasAttribute("hidden")).toBe(false);
  });
});
