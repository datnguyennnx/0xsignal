# 0xSignal Phase 2 Parity — Desktop → Mobile Unified Trade and Chart Detail

Status: the Phase 2 UX revision is as-built: one unified Trade screen, a full-screen chart
detail state, a five-slot bottom nav with a menu panel above it, a unified account
(Open Orders / Assets / Info + More), and a mobile-only order-form folder over the shared
controller. The recorded lane suites are listed in Section 6; the final Phase 2 full gate
(full suite, typecheck, build, lint) is **next**, and device verification is still pending.
This document records the parity contract, not a claim that device checks or Phases 3–4 are
complete.

Citations with a slash are relative to `packages/app/src/`. Bare filenames are unique
basenames under `features/`, `components/`, `layouts/`, `lib/`, or `stores/`. Desktop
triggers are the ones the parity contract names; the test remains the machine source of
truth.

## 1. Purpose and scope

Parity means **desktop actions are reachable on mobile**, not that the screens look alike.
No desktop Asset Detail / Trade action may be silently missing; where a feature is not an
action, cannot be triggered on desktop, or does not exist, the row is explicit (`n/a`,
`dead`, `absent`) with a reason instead of being quietly dropped.

- **In scope (Phase 2):** the `/trade/:symbol` workflow — market header, chart, split order
  book plus quick order, unified account, and the chart detail state. The spot route
  `/trade/:base/:quote` reaches the same page and is covered by the same contract
  (`pages/asset-detail.tsx:28,87-101`).
- **Out of scope:** Phase 3 (portfolio, whales, calendar, alerts, settings, wallet,
  notifications) and Phase 4 (QA, performance, consolidation, desktop regression gate).
  Neither phase is claimed done.
- **Measurement:** 75 audited rows, grouped header/chart/book/trade/positions. 66 are mapped
  controls; 9 are explicit statuses (1 `n/a`, 1 `dead`, 7 `absent`).
- **Baseline:** the architecture audit (`docs/mobile-architecture-audit.md`) records the
  shell, overlay, provider, and state-ownership context this phase builds on.

## 2. Mobile information architecture

**Route entry and boundary.** `AssetDetail` resolves the viewed instrument, then branches on
form factor: `expanded` renders the unchanged desktop `AssetContent`; `compact` and `medium`
render `MobileAssetDetail` (`pages/asset-detail.tsx:87-101`). The boundary is 48rem/64rem
(`lib/form-factor/form-factor.ts:12-15`); medium is mobile by design.

**No mobile header, no top-level tabs.** The mobile shell renders no header
(`layouts/main-layout.tsx:154-177`; `layouts/mobile/mobile-shell.tsx:37-45`), and the Trade
page is one scroll with sections rather than Chart/Book/Trade/Positions tabs.
`MobileAssetDetail` renders `data-mode="unified"` with the market header, a standard-height
chart, the split book + quick order, and the unified account
(`mobile-asset-detail.tsx:112-171`). The old tabbed IA is gone by decision, not by weakening
the contract: the same 75 desktop-action rows are asserted, with tab probes replaced by
direct section and account probes (`test/phase-2-parity.test.tsx:701-714`;
`mobile-asset-detail.test.tsx:393-415`). No row was dropped or downgraded.

**Five-slot bottom nav.** Home, Alerts | Menu (raised center) | Wallet, Settings
(`layouts/mobile/mobile-bottom-nav.tsx:38-93`). Home links to the default instrument; Alerts
and Settings are direct links; Wallet opens the nav-keyed connect flow; Menu is the center
toggle. The nav is fixed at `z-(--z-bar)` with the bottom safe-area inset. It is not inert
while the menu is open; the `MobileChrome` context hides it only in chart detail
(`mobile-bottom-nav.tsx:43-45,48-89`; `mobile-shell.tsx:11-45`). Trade and Portfolio are not
nav slots; they are reached through the Home screen and the Menu panel.

**Menu panel above the nav.** The center Menu toggles a portal `dialog` anchored above the
nav, listing the four `NAV_ROUTES`: Trade, Portfolio, Whales, Calendar
(`mobile-menu-sheet.tsx:22-24,93,121-168`). The panel is **not** a `BottomSheet`: its
backdrop is anchored at the nav's top edge and the nav stays visible and hit-testable; the
center control swaps Menu/Close and is the panel's primary close affordance
(`mobile-menu-sheet.tsx:97-119,124-130`; `mobile-menu-sheet.test.tsx:39-101`). A nav-tap,
backdrop tap, Escape, or `popstate` closes it; route selection closes it
(`mobile-menu-sheet.tsx:46-78,127-129,152`).

**Full-screen chart detail.** The header's Chart focus control switches the same screen to
`data-mode="focus"`; the chart grows to `58dvh`, and the header adds Back while keeping the
picker and Stats (`mobile-asset-detail.tsx:59-67,121-143`; `mobile-chart-panel.tsx:265-273`;
`mobile-market-header.tsx:92-153`). Chart detail **hides the bottom nav** through
`MobileChrome.setHidden(true)` (`mobile-asset-detail.tsx:62-67`; `mobile-shell.tsx:11-45`);
the Trade route's main column is already the immersive no-reserve variant
(`main-layout.tsx:31-33`). The quick order and account are hidden, not unmounted; the book
renders full; a fixed Buy/Sell strip opens the shared entry sheet
(`mobile-asset-detail.tsx:146-200`). The chart, book, account, and order-form controller keep
one mount across enter/back; Back restores the unified screen and the nav
(`mobile-chart-focus.test.tsx:253-290,340-355`).

**Split book and quick order.** Order Book and Recent Trades are two views of one surface
(`mobile-orderbook.tsx:104-105,176-180`). A depth row opens the compact row sheet. The quick
order is the mobile-only compact form from `features/trade/mobile/order-form/`
(`mobile-quick-order.tsx:14-32`); Advanced opens the mobile-only `OrderEntrySheet`, which is
always a `BottomSheet` and reuses the page controller (`order-entry-sheet.tsx:13-27`). The
market picker remains a `search-picker` full sheet (`mobile-market-picker.tsx`;
`mobile-market-header.tsx:105-121`).

**Unified account.** Three segments plus More: Open Orders (default), Assets, Info
(`mobile-positions-tabs.tsx:50-55`; `mobile-positions-panel.tsx:241-275`). Assets is the
combined Positions + Balances view (`mobile-positions-panel.tsx:375-382`); Info is the
account summary (`:353-373`). More owns TWAP, Trade History, Funding History, and Order
History (`mobile-positions-tabs.tsx:62-68`; `mobile-positions-more-sheet.tsx:19-36`). All
seven desktop tabs are reachable: Open Orders, Positions and Balances in the segments, the
remaining four behind More. Positions render as priority-field cards with Market/Limit
close and TP/SL values (`mobile-position-card.tsx`). A compact connect/sign-in notice keeps
the segment shell visible when the account is gated
(`mobile-positions-panel.tsx:60-76,444-491`). The summary stays above the segments except on
Info, where it becomes the view (`mobile-positions-panel.tsx:353-373`).

**Mobile order form.** `features/trade/mobile/order-form/` is the mobile-only folder over the
shared `OrderFormController`: shared field host, side/type/price controls, compact quick-order
fields and summary, full entry-sheet fields and summary (`order-form/index.ts:1-4`;
`order-form/order-form-shared.tsx`; `order-form/quick-order-fields.tsx:20-104`;
`order-form/entry-sheet-fields.tsx:84-219`). The desktop `OrderForm` is untouched and still
reuses a page-owned controller when one exists (`features/trade/components/order-form.tsx:21-33`).

**Nav mapping.**

| Slot                  | Destination                                         | Evidence                                                    |
| --------------------- | --------------------------------------------------- | ----------------------------------------------------------- |
| Home                  | Default instrument (`/trade/BTC` family)            | `mobile-bottom-nav.tsx:18,48-55`                            |
| Alerts                | `/alerts`                                           | `mobile-bottom-nav.tsx:57-64`                               |
| Menu (center, raised) | Panel above nav: Trade, Portfolio, Whales, Calendar | `mobile-bottom-nav.tsx:66`; `mobile-menu-sheet.tsx:143-163` |
| Wallet                | Nav-keyed connect flow                              | `mobile-bottom-nav.tsx:68-80`                               |
| Settings              | `/settings`                                         | `mobile-bottom-nav.tsx:82-89`                               |

## 3. Parity matrix

75 rows: 66 mapped + 9 status. Mapped counts: header 7, chart 13, book 7, trade 18,
positions 21. Group counts including status rows: header 8, chart 13, book 9, trade 20,
positions 25. The `desktopTrigger` column is copied from
`test/phase-2-parity.test.tsx:127-215`; the mobile column states the probe the contract
asserts (role/name or selector).

| Region    | ID                              | Desktop trigger                            | Mobile control                           | Surface                               |
| --------- | ------------------------------- | ------------------------------------------ | ---------------------------------------- | ------------------------------------- |
| header    | `header.market-picker.open`     | `trade-dropdown.tsx:119-128`               | button "Select market" (header)          | Page header                           |
| header    | `header.market-picker.search`   | `trade-dropdown-panel-parts.tsx:31-42`     | searchbox "Search markets"               | Market picker sheet                   |
| header    | `header.market-picker.category` | `trade-dropdown-panel-parts.tsx:68-97`     | tablist "Market categories"              | Market picker sheet                   |
| header    | `header.market-picker.sort`     | `trade-dropdown.columns.helpers.tsx:49-63` | button /^market/i                        | Market picker sheet                   |
| header    | `header.market-picker.select`   | `trade-dropdown-panel-parts.tsx:156-170`   | button /BTC/                             | Market picker sheet                   |
| header    | `header.price-retry`            | `asset-content.tsx:110-128`                | button "Retry" (header)                  | Page header                           |
| header    | `header.spot-contract-link`     | `market-terminal-header.tsx:74-89`         | link /0x[0-9a-f]/i (header)              | Page header                           |
| header    | `layout.drag-resize`            | `dashboard-grid.tsx:38-59`                 | n/a                                      | —                                     |
| chart     | `chart.timeframe-presets`       | `chart-header.tsx:38-44`                   | radiogroup "Chart interval"              | Chart toolbar                         |
| chart     | `chart.more-timeframes`         | `chart-header.tsx:46-69`                   | combobox "More intervals"                | Chart toolbar                         |
| chart     | `chart.alerts`                  | `chart-controls.tsx:35-37`                 | button /alerts/i                         | Chart toolbar → alert dialog          |
| chart     | `chart.indicators.open`         | `indicator-button.tsx:49-66`               | button /indicators/i                     | Chart toolbar                         |
| chart     | `chart.indicators.add`          | `config-panel.tsx:118-129`                 | button /^add$/i                          | Indicator sheet                       |
| chart     | `chart.indicators.update`       | `config-panel.tsx:118-129`                 | button /^update$/i                       | Indicator sheet                       |
| chart     | `chart.indicators.delete`       | `config-panel.tsx:118-129`                 | button /^delete$/i                       | Indicator sheet                       |
| chart     | `chart.reset-overlays`          | `chart-controls.tsx:43-60`                 | button /reset all overlays/i             | Chart toolbar                         |
| chart     | `chart.fullscreen`              | `chart-controls.tsx:62-74`                 | button /fullscreen/i                     | Chart toolbar                         |
| chart     | `chart.price-click-alert`       | `use-chart-engine.ts:298-312`              | selector `[data-tap-inspect]`            | Chart canvas tap                      |
| chart     | `chart.tap-inspect-ohlc`        | `chart-ohlc-overlay.tsx:11`                | selector `[data-tap-inspect]`            | Chart canvas overlay                  |
| chart     | `chart.zoom-pan`                | `use-chart-engine.ts:147`                  | selector `[data-mobile-chart]`           | Chart canvas                          |
| chart     | `chart.load-older-candles`      | `use-chart-engine.ts:250`                  | selector `[data-mobile-chart]`           | Chart canvas                          |
| book      | `book.view-switch`              | `orderbook-widget.tsx:158-181`             | tab "Trades"                             | Split book                            |
| book      | `book.coin-denomination`        | `orderbook-toolbar.tsx:29-43`              | combobox "Coin"                          | Split book toolbar                    |
| book      | `book.precision`                | `orderbook-toolbar.tsx:44-57`              | combobox "Price precision"               | Split book toolbar                    |
| book      | `book.row-detail`               | `orderbook-widget.tsx:107-119`             | selector `[data-orderbook-row]`          | Split book depth row → row sheet      |
| book      | `book.trade-tx-link`            | `orderbook-trades.tsx:67-77`               | link /open transaction/i                 | Split book → Trades                   |
| book      | `book.spread`                   | `orderbook-depth.tsx:513-521`              | text "Spread"                            | Split book quote strip                |
| book      | `book.mid-presentation`         | `orderbook-depth.tsx:513-521`              | text /^Mid/                              | Split book quote strip (presentation) |
| book      | `book.depth-aggregation`        | `orderbook-toolbar.tsx:27-58`              | absent                                   | —                                     |
| book      | `book.desktop-mid-price-field`  | `orderbook-depth.tsx:513-521`              | absent                                   | —                                     |
| trade     | `trade.margin-mode.open`        | `leverage-margin-bar.tsx:29-37`            | button /^(cross\|isolated)$/i            | Quick order risk bar                  |
| trade     | `trade.margin-mode.choose`      | `margin-mode-options.tsx:42-83`            | button /use isolated margin/i            | Margin mode sheet                     |
| trade     | `trade.margin-mode.confirm`     | `margin-mode-modal.tsx:80-85`              | button /set (isolated\|cross)/i          | Margin mode sheet                     |
| trade     | `trade.leverage.open`           | `leverage-margin-bar.tsx:38-46`            | button /^20x$/i                          | Quick order risk bar                  |
| trade     | `trade.leverage.set`            | `adjust-leverage-panel.tsx:52-76`          | slider                                   | Leverage sheet                        |
| trade     | `trade.order-type`              | `order-form-fields.tsx:154-173`            | tab "Limit"                              | Quick order / entry sheet             |
| trade     | `trade.side`                    | `order-form-fields.tsx:176-202`            | button /^buy/i                           | Quick order / entry sheet             |
| trade     | `trade.limit-price`             | `order-form-fields.tsx:204-224`            | spinbutton "Price"                       | Quick order / entry sheet             |
| trade     | `trade.size`                    | `order-size-field.tsx:82-121`              | spinbutton /^size \(/i                   | Quick order / entry sheet             |
| trade     | `trade.size-asset`              | `order-size-field.tsx:90-106`              | combobox "Size asset"                    | Quick order / entry sheet             |
| trade     | `trade.size-slider`             | `order-size-field.tsx:124-133`             | slider "Order size"                      | Quick order / entry sheet             |
| trade     | `trade.size-percent`            | `order-size-field.tsx:135-143`             | spinbutton "Size percentage"             | Quick order / entry sheet             |
| trade     | `trade.reduce-only`             | `order-form-fields.tsx:251-255`            | checkbox /reduce only/i                  | Entry sheet                           |
| trade     | `trade.tp-sl`                   | `order-form-fields.tsx:257-280`            | checkbox /take profit/i                  | Entry sheet                           |
| trade     | `trade.order-value`             | `order-form-summary.tsx:25-34`             | text "Order Value"                       | Quick order / entry sheet summary     |
| trade     | `trade.margin-required`         | `order-form-summary.tsx:35-38`             | text "Margin Required"                   | Quick order / entry sheet summary     |
| trade     | `trade.place-order`             | `order-form-summary.tsx:40-47`             | button "Place Order"                     | Quick order / entry sheet summary     |
| trade     | `trade.wallet-prompt`           | `use-order-form-submit.ts:42-43`           | selector `[data-testid="wallet-mount"]`  | Shared order-form controller          |
| trade     | `trade.order-confirmation`      | `use-order-form-submit.ts:56-115`          | absent                                   | —                                     |
| trade     | `trade.size-percent-presets`    | `order-size-field.tsx:123-146`             | absent                                   | —                                     |
| positions | `positions.tab.balances`        | `position-management-panels.tsx:43-49`     | tab /^assets/i (Balances inside Assets)  | Account segment                       |
| positions | `positions.tab.positions`       | `position-management-panels.tsx:50-74`     | tab /^assets/i (Positions inside Assets) | Account segment                       |
| positions | `positions.tab.open-orders`     | `position-management-panels.tsx:75-89`     | tab /^open orders/i                      | Account segment                       |
| positions | `positions.tab.twap`            | `position-management-panels.tsx:90-94`     | button "TWAP"                            | More sheet                            |
| positions | `positions.tab.trade-history`   | `position-management-panels.tsx:95-99`     | button "Trade History"                   | More sheet                            |
| positions | `positions.tab.funding-history` | `position-management-panels.tsx:100-104`   | button "Funding History"                 | More sheet                            |
| positions | `positions.tab.order-history`   | `position-management-panels.tsx:105-109`   | button "Order History"                   | More sheet                            |
| positions | `positions.coin-link`           | `positions-table.tsx:141-153`              | link /BTC/, href `/trade/BTC`            | Position card header                  |
| positions | `positions.close-market`        | `positions-table.tsx:186-194`              | button "Close Market"                    | Position card actions                 |
| positions | `positions.close-limit`         | `positions-table.tsx:195-210`              | button "Close Limit"                     | Position card actions                 |
| positions | `positions.close-limit.mid`     | `close-limit-modal.tsx:107-118`            | button "Mid"                             | Close-limit dialog                    |
| positions | `positions.close-limit.slider`  | `close-limit-modal.tsx:134-141`            | slider (unnamed)                         | Close-limit dialog                    |
| positions | `positions.close-limit.confirm` | `close-limit-modal.tsx:159-166`            | button /close position/i                 | Close-limit dialog                    |
| positions | `positions.tp-sl-values`        | `positions-table.tsx:32-42`                | text /^TP\b/                             | Position card                         |
| positions | `positions.cancel`              | `open-orders-table.tsx:64-79`              | button "Cancel"                          | Open Orders segment                   |
| positions | `positions.cancel-all`          | `open-orders-table.tsx:133-145`            | button "Cancel All"                      | Open Orders segment                   |
| positions | `positions.history-pagination`  | `position-tabs.tsx:35-43`                  | button "Previous page"                   | History view from More                |
| positions | `positions.gate.sign-in`        | `position-management.tsx:57-80`            | button "Sign In"                         | Account gate                          |
| positions | `positions.gate.connect-wallet` | `position-management.tsx:198-204`          | button "Connect Wallet"                  | Account gate                          |
| positions | `positions.balances`            | `balance-table.tsx:9-16`                   | text /available/i                        | Assets segment                        |
| positions | `positions.account-summary`     | `unified-account-summary.tsx:74-105`       | text "Portfolio Value"                   | Unified account summary               |
| positions | `positions.tp-sl-view-modal`    | `open-orders-table.tsx:84-97`              | dead                                     | —                                     |
| positions | `positions.add-margin`          | `positions-table.tsx:183-213`              | absent                                   | —                                     |
| positions | `positions.remove-margin`       | `positions-table.tsx:183-213`              | absent                                   | —                                     |
| positions | `positions.twap-entry`          | `twap-content.tsx:23-27`                   | absent                                   | —                                     |

## 4. Explicit statuses

Statuses are asserted exactly (`test/phase-2-parity.test.tsx:675-692`), and every status
row carries a reason (`:694-698`).

| ID                             | Status | Evidence / reason                                                                                                                                                                                                                                 |
| ------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `layout.drag-resize`           | n/a    | Wide-desktop dashboard drag/resize is a canvas editor; mobile is one linear scroll by design (`dashboard-grid.tsx:38-59`).                                                                                                                        |
| `positions.tp-sl-view-modal`   | dead   | `OpenOrdersTable` accepts and forwards `onViewTpSl` (`open-orders-table.tsx:89,104,158`) but never calls it; the TP/SL cell is text only (`:63`). Mobile passes a `noop` (`mobile-positions-panel.tsx:392`). No desktop trigger exists to mirror. |
| `book.depth-aggregation`       | absent | `OrderbookToolbar` exposes coin and price precision only (`orderbook-toolbar.tsx:27-58`); no depth aggregation control to map.                                                                                                                    |
| `book.desktop-mid-price-field` | absent | Desktop prints a Spread strip (`orderbook-depth.tsx:513-521`); there is no desktop mid-price field. The mobile `Mid` label is a presentation enhancement, not a desktop action.                                                                   |
| `positions.add-margin`         | absent | Desktop position actions are Market and Limit only (`positions-table.tsx:183-213`); no add-margin control exists.                                                                                                                                 |
| `positions.remove-margin`      | absent | Desktop position actions are Market and Limit only (`positions-table.tsx:183-213`); no remove-margin control exists.                                                                                                                              |
| `positions.twap-entry`         | absent | `TwapContent` is a backend-less scaffold: empty tables with no create entry (`twap-content.tsx:23-27,46,96`).                                                                                                                                     |
| `trade.order-confirmation`     | absent | `Place Order` submits immediately (`use-order-form-submit.ts:56-115`); no confirmation step exists on desktop.                                                                                                                                    |
| `trade.size-percent-presets`   | absent | `OrderSizeField` has a slider and a numeric percent input only (`order-size-field.tsx:123-146`); no 25/50/75/100 presets.                                                                                                                         |

## 5. Shared state and ownership

- **One wallet provider and one order-form controller.** `MobileAssetDetail` wraps the page
  in `WalletProvider` and `OrderFormControllerProvider` (`mobile-asset-detail.tsx:217-227`).
  `WalletProvider` is a pass-through when the app-level wagmi runtime is already mounted, so
  it does not create a second connection owner (`components/wallet-provider.tsx:220-230`).
  The controller renders exactly one `ConnectWalletMount` with the `tradeOrderForm` key
  (`order-form-controller.tsx:24-38`; mount at `:35`). Quick order and entry sheet both
  render the mobile order-form folder under that one provider (`mobile-quick-order.tsx:14-32`;
  `order-entry-sheet.tsx:13-27`).
- **One chart instance and feed, kept mounted.** `MobileChartPanel` owns one `useChartFeed`
  and one `useChartRuntime` (`mobile-chart-panel.tsx:189-197,236-247`). Chart detail changes
  the height and hides siblings; it does not remount the chart
  (`mobile-asset-detail.tsx:137-171`; `mobile-chart-focus.test.tsx:275-289,340-355`).
- **One order-book model and WS.** Mobile renders the shared `OrderbookWidget` model through
  `useOrderbookWidget`, which calls `useHyperliquidOrderbook` (shared store plus one WS
  subscription) and the shared trade-UI view state (`mobile-orderbook.tsx:104-105,176-180`;
  `use-orderbook-widget.ts:51-65`; `use-hyperliquid-orderbook.ts:86-132`).
- **One account mount and shared actions.** The unified screen mounts `MobilePositionsPanel`
  once, with one `tradePositionManagement` wallet mount
  (`mobile-asset-detail.tsx:169-171`; `mobile-positions-panel.tsx:505-525`). It reuses
  `usePositionManagementData`, `usePositionActions`, `OpenOrdersTab`, `BalancesTab`, and the
  history tabs (`mobile-positions-panel.tsx:277-412`).
- **MobileChrome owns nav visibility.** `mobile-shell.tsx` provides the hidden flag and the
  nav slot; `MobileAssetDetail` sets it for chart detail and clears it on back/unmount
  (`mobile-shell.tsx:11-45`; `mobile-asset-detail.tsx:59-67`). The `MobileShell` harness also
  renders a fullscreen main variant without the 5.5rem reserve (`mobile-shell.tsx:8-9,37-44`).
  It is chrome state, not a second shell or route.
- **Known adapters, all one-way.** `features/asset-detail/mobile/mobile-quick-order.tsx:1`
  re-exports the trade mobile quick order so the asset feature does not fork it.
  `OrderEntrySheet` is a mobile-only `BottomSheet` adapter, not a shared overlay role
  (`order-entry-sheet.tsx:13-27`). The mobile order-form folder is mobile-only presentation
  over the shared controller (`order-form/index.ts:1-4`). Desktop `OrderForm` keeps its
  signature and reuses a page-owned controller instead of nesting a second
  (`order-form.tsx:21-33`); the desktop adapter is proven by `order-form-panel.test.tsx` (5)
  and `order-form-contract.test.ts` (6).
- **No duplicate query/WS/provider owners.** Market store/WS, query client, and user stream
  stay above the shell swap; the mobile page composes existing hooks and one controller
  rather than new clients. TP/SL values still come from the existing open-orders map
  (`mobile-positions-panel.tsx:298`; `trigger-utils.ts:119-139`).

## 6. Verification

The parity contract is re-runnable and recorded at **21/21 tests**, including the `afterAll`
that requires every mapped row to have been asserted
(`test/phase-2-parity.test.tsx:651-656`). That is 66/66 mapped rows plus 9 status rows.

Recorded lane suites (counts as written in the files; the final gate re-runs everything):

| Lane suite                 | Tests | Scope                                                                           |
| -------------------------- | ----- | ------------------------------------------------------------------------------- |
| T-PARITY                   | 21/21 | Matrix, statuses, unified screen, header, chart, book, trade, account, nav      |
| T-NAV                      | 10/10 | Five slots, menu panel above the nav, wallet slot, nav mounted while open       |
| T-ACCOUNT                  | 15/15 | Three segments + More, cards, gates, desktop position management                |
| T-TRADE                    | 11/11 | Unified screen, split, state preservation, header/picker, route integration     |
| T-CHART                    | 8/8   | Toolbar, taps, standard/detail heights, one engine/feed, desktop chart contract |
| T-FOCUS                    | 4/4   | Full-screen enter/back without remount, sticky Buy/Sell, state, nav hidden      |
| L1 nav/account gate        | 25/25 | T-NAV + T-ACCOUNT                                                               |
| L2 screen gate             | 44/44 | T-TRADE + T-CHART + T-FOCUS + T-PARITY                                          |
| Mobile order form          | 4/4   | Folder fields/summaries share controller state with the quick order             |
| Quick order                | 4/4   | Compact controls, Advanced sheet, one submit path, wallet gate                  |
| Desktop order-form adapter | 5 + 6 | `order-form-panel` 5, `order-form-contract` 6                                   |
| Mobile book                | 19/19 | Split book, views, toolbar, row sheet; shared book suites run separately        |

The final Phase 2 full gate — full suite, typecheck, build, lint — is still pending and is
the next step:

```
bun --cwd packages/app test
bun --cwd packages/app run typecheck
bun --cwd packages/app run build
bun run lint:strict
```

## 7. HUMAN-CHECK and device gaps

- [ ] **Menu panel above the nav in a real browser.** Confirm the center Menu opens the panel
      anchored above the nav, the nav stays visible and hit-testable (no scrim over it), the
      panel scrolls on short viewports, and Close/Escape/backdrop restore focus
      (`mobile-menu-sheet.tsx:22-24,93,121-168`).
- [ ] **Chart detail is nav-hidden and full-screen.** Confirm the nav disappears, the Trade
      main column has no dead reserve, Back restores both, and the chart/book/account are not
      remounted (`mobile-shell.tsx:11-45`; `mobile-chart-focus.test.tsx:253-290`).
- [ ] **Sticky Buy/Sell offset.** Confirm the fixed strip clears the home indicator, does not
      leave a dead gap where the hidden nav used to sit, and does not overlap the entry-sheet
      detent or the last account content (`mobile-asset-detail.tsx:41-47,173-200`).
- [ ] Five-slot nav at 320, 360, 375, 390, 430px: labels fit without wrap, the raised center
      slot stays tappable, safe area is correct, and the row does not horizontal-scroll.
- [ ] Split book stacks below 22rem and the quick order remains usable at 320px
      (`mobile-asset-detail.tsx:146-151`).
- [ ] Sheet drag, keyboard, safe-area, `dvh`, and reduced-motion behavior (`BottomSheet`
      primitives).
- [ ] Real finger tap on the chart reaches the crosshair and price-alert path
      (`mobile-chart-panel.tsx:227`; `mobile-chart.test.tsx:384`).
- [ ] Chart fullscreen and `dvh` behavior on a device; happy-dom cannot prove native
      fullscreen or viewport resize.
- [ ] Book row tap and scroll arbitration between the depth list and the bottom sheet.
- [ ] AlertSheet still rides the shared dialog chrome; the mobile host re-tags it
      (`alert-sheet.tsx:90-130`; `mobile-chart-panel.tsx:42-73`). Phase 3 shared refactor.
- [ ] Close-limit slider has no visible/accessible name; the contract selects it by role
      only (`close-limit-modal.tsx:134-141`; `test/phase-2-parity.test.tsx:194`).
- [ ] Desktop regression: trading layout, chart, order form, positions, overlays unchanged.

## 8. Cleanup and deferred work

- **Dead chart-detail layout component.** `mobile-chart-focus.tsx` is no longer imported by
  the app; the as-built layout lives in `mobile-asset-detail.tsx`. The focus test mounts
  `MobileAssetDetail`, and `mobile-wallet-boundary.test.tsx` still reads the file as a source
  contract — Phase 4 removal/consolidation.
- **Legacy order-form risk surfaces.** `order-form-leverage.tsx` is no longer imported by the
  app and still imports `adjust-leverage-modal.tsx` and `margin-mode-modal.tsx`; the live path
  is the controller's risk editors (`order-form-controller.tsx:59-240`). None of the three is
  in the production import path; the two modals are still read by contract/style tests
  (`adjust-leverage-panel.test.tsx:45`; `modal-frame.test.ts:28-30`;
  `styles/__tests__/state-layer.test.ts:131`) — Phase 4 removal.
- **Phase 3:** portfolio, whales, calendar, alerts, settings, wallet/notifications — not
  started here and not claimed done.
- **Phase 4:** responsive/visual QA, accessibility, performance, architecture-test extension,
  desktop regression, and overlay consolidation — not started and not claimed done.

## 9. Decisions

- **Five slots, menu layer above the nav.** Home and Alerts lead, Menu is the raised center,
  Wallet and Settings close; the feature destinations live in the panel above the nav, which
  leaves the nav visible and tappable. The panel is not a scrimmed sheet over the nav.
- **Chart detail is a full-screen layout state, not a route or a remount.** It hides the nav
  and the unified siblings, keeps one chart/book/account/controller mount, and restores them
  on Back.
- **No top-level tabs on mobile Trade.** The unified screen and chart detail replace the old
  tabbed IA. The parity contract kept every row and changed only the navigation probe shape,
  so the replacement did not weaken coverage.
- **Account is three segments plus More.** Assets combines Positions and Balances; Info owns
  the summary; the remaining desktop tabs stay reachable from More.
- Desktop and mobile share business logic; only presentation differs. Mobile imports shared
  feature hooks, stores, and actions, never a forked copy.
- The order form is one controller with two mobile presentations; the compact quick order and
  the entry sheet are not two forms. The mobile-only folder owns their presentation.
- Dead or absent desktop features are not invented for mobile. They are recorded with
  evidence so the matrix stays honest.
