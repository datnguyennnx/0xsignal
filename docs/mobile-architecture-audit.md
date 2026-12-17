# 0xSignal Mobile Architecture Audit

Phase 0 deliverable, updated as-built after Phase 1 and the Phase 2 UX revision landed. The
revision locked a five-slot bottom nav with a menu panel above it, a full-screen chart detail
state, a three-segment account plus More, and a mobile-only order-form folder. Citations with
a slash are relative to `packages/app/src/`; bare filenames are unique basenames under
`features/`, `components/`, `layouts/`, `lib/`, or `stores/`. Package files carry their
package prefix. Pending gate or device items are flagged.

## 1. Executive summary and scope

0xSignal is adding a **second presentation architecture**, not a CSS restyle. Desktop stays
intact, and both architectures consume the same business logic: market store, WebSocket
clients, query client, order submission, account and alert streams. Nothing clones business
logic into a mobile fork.

- **Phases 0–2:** this audit records routes, overlays, state ownership, and dependency rules.
  Phase 1 (form factor, overlay core, shell swap, sheet primitives) and the Phase 2 revision
  (unified Trade screen, full-screen chart detail, five-slot nav with the menu above it,
  three-segment account, mobile order-form folder) are as-built; lane suites are recorded in
  Section 10, and the Phase 2 final gate and device checks are pending.
- **Desktop is preserved:** the existing desktop composition remains the reference for every
  route, and Phase 4 includes an explicit desktop regression gate.
- **No mechanical folder refactor:** variants exist only where presentation diverges, and the
  dependency tests enforce the direction.

The operator's three absolutes govern every later phase: no business-logic clone; not
everything becomes a bottom sheet; no mechanical folder refactor. Boundaries follow
dependency direction, not a directory fashion.

## 2. Stack and baseline

Bun 1.4.5 workspaces (`packages/*`) as package manager, runtime, script runner, tests
(`bun test` with happy-dom 21.0.4), typecheck (`bun check`), and formatter (`bun fmt`); React
19.3.1, React Router 8.5.1; the app builds, runs dev, and previews with Vite 8 (`vite 8.3.4`,
`@vitejs/plugin-react 6.1.2`, `@tailwindcss/vite 4.3.3`, `tailwindcss 4.3.3`,
`rollup-plugin-visualizer 7.1.1`, `packages/app/vite.config.ts`); `oxlint --max-warnings 0`
with knip, react-doctor, jscpd, and husky kept (the custom Bun app build scripts are
removed, and Vitest, Turbo, oxfmt, and the TypeScript package remain outside the baseline;
Docker images use Bun 1.4.5 with `bun pm fetch` and offline installs) (root
`package.json:5,10-12,18`; `packages/app/package.json`; `packages/app/vite.config.ts`). The
Stage-0 baseline was **1497 pass / 0 fail** in 4.03s with clean typecheck/build; it predates
Phases 1–2 and is not the Phase 2 gate. Section 10 records only the lane counts observed in
this revision.

## 3. Route and screen inventory

Every manifest entry is listed, plus the index redirect and the bare auth branch.

| Route                 | Page            | Primary task                          | Desktop composition                                                                                                                      | State owners                                              |
| --------------------- | --------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `/`                   | redirect        | Canonical entry                       | Index loader redirects to `/trade/BTC` (`lib/routes.ts:169`)                                                                             | Route loader only                                         |
| `/auth/callback`      | `auth-callback` | Complete sign-in, popup handoff       | Bare branch, no main layout (`lib/route-manifest.ts:40-45`)                                                                              | Auth store, mutation state, query cache                   |
| `/trade`              | `asset-detail`  | Redirect to default instrument        | Loader redirects to `/trade/BTC` (`lib/route-manifest.ts:46-52`)                                                                         | Route loader; shared asset-detail chunk                   |
| `/trade/:base/:quote` | `asset-detail`  | Inspect a spot market, trade          | Market header + dashboard grid + order form + positions (`features/asset-detail/components/asset-content.tsx`, `asset-trading-grid.tsx`) | Market store/stream, query cache, chart, local order form |
| `/trade/:symbol`      | `asset-detail`  | Inspect a perp market, trade          | Same composition; perp header metrics and funding (`asset-content.tsx:63-106`)                                                           | Market store/stream, query cache, chart, local order form |
| `/portfolio`          | `portfolio`     | Review own account, positions, orders | Page header, overview, position stack (`features/portfolio/components/portfolio-view.tsx:26-84`)                                         | Auth store, portfolio queries, user stream                |
| `/whales`             | `whales`        | Scan large positions, open a wallet   | Page header + whale positions table (`pages/whales.tsx:62-80`)                                                                           | Infinite positions query                                  |
| `/whales/:address`    | `whale-detail`  | Read-only wallet due diligence        | Page header, overview, read-only positions (`pages/whale-detail.tsx:11-23`)                                                              | Route param, portfolio queries, whale stream bridge       |
| `/calendar`           | `calendar`      | Browse market events                  | Full-height calendar board (`pages/calendar.tsx:6-16`)                                                                                   | Local anchor/category state, calendar queries             |
| `/alerts`             | `alerts`        | Manage alert rules and deliveries     | Alerts manager + delivery panel + alert sheet (`pages/alerts.tsx:20-70`)                                                                 | Auth store, deliveries query, alert WS, local sheet state |
| `/settings`           | `settings`      | Change interface settings             | Settings nav + interface pane, URL-selected tab (`pages/settings.tsx:31-60`)                                                             | URL `tab` param, app store theme                          |
| `*`                   | `not-found`     | Recover to trade                      | Centered 404 (`pages/not-found.tsx:7-37`)                                                                                                | None                                                      |

Manifest order is render order, and both dynamic trade paths share one page chunk
(`lib/route-manifest.ts:38-74`). `NAV_ROUTES` remains the four feature destinations (Trade,
Portfolio, Whales, Calendar) (`lib/routes.ts:111-113`); the mobile nav instead draws Home,
Alerts, Menu, Wallet, and Settings, and the menu panel lists those four feature routes
(`mobile-bottom-nav.tsx:48-89`; `mobile-menu-sheet.tsx:143-163`). At compact/medium, `/trade`
renders `MobileAssetDetail` instead of `AssetContent` (`pages/asset-detail.tsx:87-101`);
every other route keeps its desktop composition inside the mobile shell.

## 4. Mobile information architecture

### No header

The mobile shell renders **no header**: `MainLayout` mounts the main column with `MobileNavSlot`
(`main-layout.tsx:154-177`; `mobile-shell.tsx:37-45`), and the asset route uses an immersive
main column with no 5.5rem reserve (`main-layout.tsx:31-33`; `mobile-asset-detail.tsx:36-39`).

### Five-slot bottom nav

| Slot                  | Role                                         | Evidence                                                   |
| --------------------- | -------------------------------------------- | ---------------------------------------------------------- |
| Home                  | Default-instrument link; default destination | `mobile-bottom-nav.tsx:18,48-55`                           |
| Alerts                | Direct route link                            | `mobile-bottom-nav.tsx:57-64`                              |
| Menu (center, raised) | Toggles the menu panel above the nav         | `mobile-bottom-nav.tsx:66`; `mobile-menu-sheet.tsx:97-119` |
| Wallet                | Opens the nav-keyed connect flow             | `mobile-bottom-nav.tsx:68-80`                              |
| Settings              | Direct route link                            | `mobile-bottom-nav.tsx:82-89`                              |

The nav is fixed at `z-(--z-bar)`, includes the bottom safe-area inset, and stays mounted
while the menu panel is open (`mobile-bottom-nav.tsx:29-35,43-45,86`). `MobileChrome` hides
it in chart detail via the `hidden` attribute (`mobile-shell.tsx:11-45`;
`test/phase-2-parity.test.tsx:989-1046`).

### Menu panel above the nav

The center Menu toggles a portal `dialog` anchored above the nav, listing all four
`NAV_ROUTES` with icons and descriptions (`mobile-menu-sheet.tsx:22-24,93,121-168`). The
panel is **not** a `BottomSheet` and there is no scrim over the nav: the backdrop is anchored
at the nav's top edge, the nav is neither inert nor `aria-hidden`, and the center control
stays tappable and swaps Menu/Close (`mobile-menu-sheet.tsx:97-130`;
`mobile-menu-sheet.test.tsx:39-77`). Route selection, backdrop tap, Escape, and `popstate`
close it; body scroll locks while open (`mobile-menu-sheet.tsx:46-91,127-129,152`). The old
mobile header and `HeaderNavSheet` path are retired.

### Unified Trade screen (no top-level tabs)

`MobileAssetDetail` renders one scroll with `data-mode="unified"` and these sections, in
order (`mobile-asset-detail.tsx:112-171`):

| Section                  | Content                                                          | Evidence                                                                                                  |
| ------------------------ | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Market header            | Pair, mark/price, 24h change, Stats, chart-detail toggle, picker | `mobile-market-header.tsx:88-209`                                                                         |
| Chart                    | Standard height ~42dvh; toolbar, taps, indicators, fullscreen    | `mobile-chart-panel.tsx:265-273`                                                                          |
| Split book + quick order | Book/Trades beside the compact form; depth-row sheet             | `mobile-asset-detail.tsx:146-167`; `mobile-orderbook.tsx:104-105,176-180`; `mobile-quick-order.tsx:14-32` |
| Unified account          | Summary + Open Orders / Assets / Info + More                     | `mobile-positions-panel.tsx:241-412`                                                                      |

There is no Chart/Book/Trade/Positions tablist. The old tabbed IA was removed by decision;
the parity contract kept every row and moved its probes to the unified sections and account
views (`test/phase-2-parity.test.tsx:701-714`; `mobile-asset-detail.test.tsx:393-415`).
Split Book/Trades and account segments are contextual views; order type, timeframe, side,
leverage, margin mode, indicators, Stats, and chart detail change local state or data.

### Chart detail (full-screen, chrome hidden)

| Aspect              | As built                                                                      | Evidence                                                            |
| ------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Trigger             | Header "Chart focus"; Back returns                                            | `mobile-market-header.tsx:92-135`                                   |
| Chrome              | Bottom nav hidden; Trade main is already immersive/no-reserve                 | `mobile-asset-detail.tsx:62-67`; `main-layout.tsx:31-33`            |
| Chart height / book | `58dvh`; book full; quick order hidden                                        | `mobile-chart-panel.tsx:267-273`; `mobile-asset-detail.tsx:146-160` |
| Account             | Hidden, not unmounted                                                         | `mobile-asset-detail.tsx:169-171`                                   |
| Sticky actions      | Fixed Buy/Sell strip with its own bottom offset; opens the shared entry sheet | `mobile-asset-detail.tsx:41-47,173-200`                             |
| State               | Chart, book, account, controller, and indicators keep one mount               | `mobile-chart-focus.test.tsx:253-290,313-355`                       |

Detail is a layout mode, not a route: no navigation, no remount, and no second chart or
order-form provider (`mobile-asset-detail.tsx:112-227`).

### Unified account

| View        | Content                                             | Entry                                                                                   |
| ----------- | --------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Open Orders | Default; Cancel / Cancel All                        | Segment (`mobile-positions-tabs.tsx:50-55`; `mobile-positions-panel.tsx:388-398`)       |
| Assets      | Positions cards + Balances table                    | Segment (`mobile-positions-panel.tsx:375-382`)                                          |
| Info        | Unified account summary                             | Segment (`mobile-positions-panel.tsx:353-373`)                                          |
| More        | TWAP, Trade History, Funding History, Order History | More sheet (`mobile-positions-tabs.tsx:62-68`; `mobile-positions-more-sheet.tsx:19-36`) |

All seven desktop tabs are reachable: Open Orders, Positions and Balances in the segments,
the remaining four behind More. A gated account keeps the segment shell and one compact
connect/sign-in notice (`mobile-positions-panel.tsx:60-76,444-491`). The summary sits above
the segments except on Info, where it becomes the view. The account uses one
`tradePositionManagement` wallet mount (`mobile-positions-panel.tsx:505-525`). The same panel
still offers a `presentation="full"` seven-tab strip for non-unified placements
(`mobile-positions-panel.tsx:223-253`).

### Mobile order form

`features/trade/mobile/order-form/` is a mobile-only folder over the shared
`OrderFormController`: shared change host, side/type/price controls, compact quick-order
fields and summary, and full entry-sheet fields and summary (`order-form/index.ts:1-4`;
`order-form/order-form-shared.tsx`; `order-form/quick-order-fields.tsx:20-104`;
`order-form/entry-sheet-fields.tsx:84-219`). The split renders the compact form; Advanced
opens `OrderEntrySheet`, always a `BottomSheet` at the full detent, reusing the page
controller (`mobile-quick-order.tsx:14-32`; `order-entry-sheet.tsx:13-27`). Desktop
`OrderForm` is untouched and reuses a page-owned controller when one exists
(`features/trade/components/order-form.tsx:21-33`).

### Navigation map

```
Root (no mobile header)
├─ Home (nav) ─ Unified Trade screen
│  ├─ Market header ─ Stats + market picker sheet
│  ├─ Chart ─ toolbar, indicators, fullscreen
│  ├─ Split book ─ Book | Trades ─ depth row sheet
│  ├─ Quick order ─ Order Entry sheet (shared controller)
│  ├─ Account ─ Open Orders / Assets / Info + More
│  └─ Chart detail ─ full-screen, nav hidden, sticky Buy/Sell
├─ Alerts (nav)
├─ Menu (center) ─ panel above the nav ─ Trade, Portfolio, Whales, Calendar
├─ Wallet (nav) ─ connect-wallet flow
├─ Settings (nav)
└─ Auth callback (bare) / Not found
```

## 5. Desktop-to-mobile region mapping

Tables become **prioritized cards**, never smaller tables.

| Desktop region        | Mobile home                                 | Mapping                                                                            |
| --------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------- |
| Market header         | Unified screen top summary                  | Symbol, price, 24h change; funding/volume/open interest behind Stats               |
| Chart panel/toolbar   | Unified screen chart                        | Same toolbar; chart detail grows to `58dvh` and hides chrome                       |
| Order book            | Split book rail                             | Same widget; compact layout; depth row sheet                                       |
| Recent trades         | Split book Trades view                      | Second view, not a third surface                                                   |
| Order form            | Split quick order + Order Entry sheet       | Mobile order-form folder over the shared controller; full sheet for advanced entry |
| Leverage/margin       | Quick-order risk bar + policy overlays      | `form`/dialog roles, not ad-hoc sheets                                             |
| TP/SL                 | Entry-sheet risk fields + card TP/SL values | Shared order form and open-orders map                                              |
| Positions / balances  | Account Assets view                         | Position cards plus the shared balances table                                      |
| Open orders / summary | Account Open Orders / Info                  | Card per order; compact summary values                                             |
| Wallet connect        | Nav Wallet slot + inline gates              | One wallet flow, keyed mounts                                                      |

Position card priority (`positions-table.tsx:271-283`): coin + side, size/value, PnL/ROE,
entry/mark, liquidation, margin/mode, TP/SL, then Market/Limit close.

## 6. Overlay, provider, and adapter decisions

| System                       | As built                                                                                                                                 | Evidence                                                                                                      |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Overlay policy / BottomSheet | Semantic role → presentation per form factor; detents 40/70/88/100dvh, focus trap, Escape precedence, ref-counted scroll lock, safe area | `overlay-policy.ts:5-24`; `bottom-sheet.tsx:24-39,69-126,191-240`                                             |
| Menu panel                   | Portal `dialog` anchored above the nav; backdrop stops at the nav; nav stays hit-testable                                                | `mobile-menu-sheet.tsx:22-24,93,121-168`                                                                      |
| Overlay stack                | Stack/host/policy core exists and is tested, but is **not mounted in `App.tsx`**; legacy dialogs remain                                  | `overlay-stack.ts`; `overlay-provider.tsx`; `App.tsx:18-37`                                                   |
| Mobile chrome                | `MobileChrome` hides the nav; `MobileShell`'s fullscreen variant drops the reserve for isolated shell use                                | `mobile-shell.tsx:8-45`                                                                                       |
| Page wallet                  | `WalletProvider` wraps the mobile Trade page; it passes through when the app-level wagmi runtime is already mounted                      | `mobile-asset-detail.tsx:217-227`; `wallet-provider.tsx:220-230`                                              |
| Order-form controller        | One provider owns form state and one `tradeOrderForm` wallet mount                                                                       | `order-form-controller.tsx:24-38`; `mobile-asset-detail.tsx:217-227`                                          |
| Chart                        | One `useChartFeed` + one `useChartRuntime` per mounted chart; detail does not remount                                                    | `mobile-chart-panel.tsx:189-247`                                                                              |
| Order book / account         | One shared book model/WS and view state; one account panel and one `tradePositionManagement` mount                                       | `mobile-orderbook.tsx:104-105,176-180`; `use-orderbook-widget.ts:51-65`; `mobile-positions-panel.tsx:505-525` |

**Known adapters (one-way, no forks):**

- `features/asset-detail/mobile/mobile-quick-order.tsx:1` re-exports the trade mobile quick
  order; the asset feature does not own a second implementation.
- `OrderEntrySheet` is a **mobile-only `BottomSheet`**, not a shared overlay role; it renders
  the shared mobile entry fields and keeps controller state when closed
  (`order-entry-sheet.tsx:13-27`). The mobile order-form folder owns mobile presentation only;
  every field writes through the shared controller (`order-form/index.ts:1-4`;
  `order-form/order-form-shared.tsx:29-78`).
- Desktop `OrderForm` keeps `symbol/assetIndex/markPrice/variant` and reuses a page-owned
  controller instead of nesting a second (`order-form.tsx:21-33`). The adapter is proven by
  `order-form-panel.test.tsx` (5) and `order-form-contract.test.ts` (6).

The menu panel and mobile order entry use different mechanisms by design: the menu is an
anchored dialog above the nav, while order entry, book-row detail, and account More use
`BottomSheet`. The alert sheet still rides the shared dialog chrome and is re-tagged by the
mobile chart host; that shared refactor stays Phase 3/4 (`mobile-chart-panel.tsx:42-75`).

## 7. Form-factor and shell design

| Breakpoint              | Form factor | Shell   | Evidence                              |
| ----------------------- | ----------- | ------- | ------------------------------------- |
| `< 48rem`               | compact     | mobile  | `lib/form-factor/form-factor.ts:3-16` |
| `48rem ≤ width < 64rem` | medium      | mobile  | `use-form-factor.ts:11-22`            |
| `≥ 64rem`               | expanded    | desktop | `form-factor-boundary.tsx:18-20`      |

`80rem` is **not** a form-factor boundary. It is the container threshold where Asset Detail
hands off to the wide dashboard grid (`module-grid.ts:20-37`; `asset-trading-grid.tsx:193-214`).
Treat it as a content breakpoint, not a shell breakpoint.

- `MainLayout` is the integrated shell (`layouts/main-layout.tsx:129-184`): one wrapper
  carries a single `data-shell` and `data-shell-content`; only the chrome swaps. Mobile
  renders main + `MobileNavSlot` with no header; desktop renders `AppHeader`
  (`main-layout.tsx:154-177`).
- One stable `<main id="main-content"><Outlet/></main>` sits in a wrapper that never changes
  identity, so the route subtree survives the swap (`main-layout.tsx:165-174`).
- `MobileChromeProvider` wraps the shell so either layout path can hide the nav; the nav slot
  reads the same flag (`main-layout.tsx:136-182`; `mobile-shell.tsx:11-45`).
- Providers and the side-panel region stay outside the swapped chrome:
  `AppSidePanelProvider` wraps the shell and `SidePanelRegion` sits beside it
  (`main-layout.tsx:137,179`); `QueryClientProvider`, wallet root, alert stream, and the
  streams stay above it (`App.tsx:18-37`). Chrome swaps; data owners do not.
- The Trade route uses the immersive main class and no 5.5rem reserve (`main-layout.tsx:31-33`;
  `mobile-asset-detail.tsx:36-39`). Chart detail hides the nav; `MobileShell`'s fullscreen
  variant is the no-reserve shell used by isolated shell tests (`mobile-shell.tsx:8-9,37-44`).
  Other mobile routes keep the reserve (`main-layout.tsx:28-29`).

## 8. State ownership and performance

| Owner                    | Scope                                                                        | Evidence                                                                                    |
| ------------------------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Market data store        | Singleton Zustand store; one stream client per app                           | `stores/use-market-data-store.ts:528,544-550`                                               |
| Market WS / user stream  | One shared socket; user channels ref-counted with REST fallback              | `market-stream-client.ts:310-314`; `use-user-data.ts:225-245`                               |
| Alert WS / query client  | One alert mount; one module query client with retry/staleness                | `use-alert-stream.ts:195`; `App.tsx:13-16,30`; `query-client.ts:17-39`                      |
| Order form / submit      | Local side/type/size/price under one controller; one submit mutation         | `order-form-controller.tsx`; `order-form-state.ts:48-64`; `use-order-form-submit.ts:52-115` |
| Chart                    | One chart instance per mounted chart; lightweight-charts `^5.2.1`            | `use-chart-runtime.ts:44-62`; `packages/app/package.json:35`                                |
| Mobile chrome            | One hidden flag for nav visibility; not a second shell                       | `mobile-shell.tsx:11-45`                                                                    |
| Mobile Trade composition | One chart, one book, one account, one controller, one `tradeOrderForm` mount | `mobile-asset-detail.test.tsx:393-415`; `mobile-chart-focus.test.tsx:275-289`               |

State preservation policy:

- Route state lives in the URL (`app-side-panel-context.ts:24-53`); transient UI state stays
  local. Chart detail changes the chrome flag, layout classes, and `hidden`; it does not
  unmount the chart, book, account, or controller.
- Never duplicate a provider, stream, or query client per form factor. Shells are chrome;
  data owners sit above them. The market client initializes idempotently
  (`use-market-data-store.ts:544-550`), user channels are ref-counted
  (`use-user-data.ts:207-222`), and the alert stream has one mount.

## 9. Dependency rules

Presentation depends on shared feature logic, never the reverse. Desktop must not import
mobile presentation, shared logic must not import either variant, overlays import no
features/layouts, form-factor code imports no layouts/overlays/features, and routes are
single-sourced from the manifest (`presentation-boundaries.test.ts:86-189`). No import
cycles; stores import no features; lib imports no stores or features
(`architecture-cycles.test.ts:138-224`). A needed exception is a re-decomposition, not a
widened import.

## 10. As-built Phase 1 and Phase 2 status

Gate counts are lane handoffs. The final full gate (all tests + typecheck + build + lint) is
pending.

| Level / workstream                    | As built                                                                                                 | Gate                                     |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Phase 1 L0 contracts                  | Six contract files; five started RED; presentation boundaries stayed GREEN                               | 5 RED valid; presentation-boundaries 9/9 |
| Phase 1 L1 overlay core / form factor | Stack, provider, host, policy, types; `lib/form-factor/*`                                                | 13/13; 11/11                             |
| Phase 1 L1 shells                     | Mobile shell + desktop shell parity                                                                      | 4/4 + 16/16                              |
| Phase 1 L2 primitives                 | `BottomSheet` + `SheetHeader`; `ActionSheet`, `ResponsiveOverlay`, `ResponsiveDialog`; shell integration | 78/78                                    |
| Phase 1 L3/L4 migration               | Nav sheet migrated to `BottomSheet`; proof migration only                                                | 103/103                                  |
| Phase 2 L1 nav                        | Five-slot bottom nav + menu panel above the nav                                                          | 10/10                                    |
| Phase 2 L1 account                    | Open Orders / Assets / Info + More, cards, gates, desktop position management                            | 15/15                                    |
| Phase 2 L2 screens                    | Unified Trade screen, split, chart, full-screen detail, parity                                           | 44/44                                    |
| Phase 2 contract                      | 75 rows: 66 mapped / 9 status; every mapped row asserted                                                 | 21/21                                    |
| Phase 2 order form                    | Mobile order-form folder + quick order; desktop adapter                                                  | 4/4 + 4/4; panel 5 + contract 6          |

Phase 2 as built: no mobile header; five slots; one unified Trade screen with no top-level
tabs; the menu panel sits above the nav, which stays visible and hit-testable; chart detail
is full-screen with the nav hidden and a sticky Buy/Sell strip; the account exposes three
segments plus More; one controller, one chart, one book, one account mount per page, and one
mobile-only order-form folder. The old tabbed probes were replaced by unified/account probes
without dropping any of the 75 rows. The final Phase 2 gate and the device checks in
Section 13 are still pending.

## 11. Phase 3-4 backlog

- **Phase 3:** Portfolio (summary, positions, balances, history as cards); Whales and Whale
  Detail (wallet list cards, read-only wallet cards, stream bridge); Calendar (agenda/board,
  event detail via `contextual-detail`); Alerts (rule cards, delivery inbox, editor sheets);
  Settings (sectioned mobile list, URL tab preserved); wallet/notifications; shared overlay
  cleanup (alert sheet off the shared dialog chrome).
- **Phase 4:** responsive/visual QA at 320/360/375/390/430px, tablet, desktop; accessibility;
  performance; architecture-test extension; desktop regression; consolidation of duplicate
  overlay paths and the dead chart-detail layout component.

Phase 3 and Phase 4 are not started and are not claimed done.

## 12. Decisions, open questions, risks

**Decisions**

- Second presentation architecture with shared business logic; desktop preserved. Operator
  absolutes: no business-logic clone, no blanket bottom-sheet conversion, no mechanical
  refactor.
- Mobile has no header and no top-level Trade tabs. One unified screen plus a full-screen
  chart detail and a five-slot nav with the feature menu above it is the navigation model.
- Chart detail is a layout mode on the same screen, not a route; it hides the nav and the
  unified siblings, and the chart, book, account, and controller survive enter/back.
- Account is three segments plus More: Assets combines Positions and Balances; Info owns the
  summary; the remaining desktop tabs stay reachable.
- One order-form controller with a mobile-only order-form folder; one chart engine/feed; one
  order-book model/WS; one account mount.
- Overlay presentation is resolved by semantic role and form factor
  (`overlay-policy.ts:5-24`). One coordinated overlay host and one `BottomSheet` primitive;
  the menu is an anchored panel, not a sheet; the stack host stays unmounted until Phase 4.
- Shell swaps chrome; the route subtree and data providers stay mounted.

**Open questions**

- Base UI Dialog scroll locking once the stack provider is mounted; do panel URL params
  survive a form-factor swap, and should an open sheet close when crossing to desktop?
- Is medium (tablet) a narrower mobile shell or a compressed desktop? Current mapping sends
  medium to mobile (`form-factor-boundary.tsx:18-20`); no tablet composition exists.
- Should TWAP become an order-form type, and should chart fallback fullscreen become a
  route-like surface (`position-management-panels.tsx:90-94`)?
- Which legacy dialogs migrate first, and when should the dead `mobile-chart-focus.tsx`
  layout component and its source-contract reference be removed?

**Risks**

- **Menu anchor and nav hit-test.** The panel is anchored to the measured nav height and the
  backdrop stops at the nav; happy-dom proves mount/anchoring, not real pointer hit-testing,
  short-viewport scrolling, or focus return (`mobile-menu-sheet.tsx:50-60,93,121-168`).
- **Chart-detail sticky bar offset.** The fixed Buy/Sell strip uses its own bottom offset and
  the nav is hidden; a dead gap or overlap with the safe area cannot be proven in happy-dom
  (`mobile-asset-detail.tsx:41-47,173-200`).
- **Drag, keyboard, and dvh behavior** cannot be proven in happy-dom. Side-panel Escape/Back
  remains unintegrated: the panel only yields to `isOverlayOpen()` (`side-panel.tsx:82-83`),
  `BottomSheet` does not register there, and Back is broken by `replace: true`
  (`app-side-panel-context.ts:30`).
- **Tablet intermediate widths** have no composition or device coverage; medium reuses mobile.
- **Stream/WS duplication** relies on idempotent client init and ref-counted channels
  (`use-market-data-store.ts:544-550`; `use-user-data.ts:207-222`); no shell-level socket
  test across a swap.
- **Wallet mounts** can drift; the DEV guard catches only a duplicate key
  (`connect-wallet-loader.ts:22-33`), and the Trade page now composes nav, order-form,
  order-entry, and position-management mounts.
- **Test coverage gaps:** no real-browser, visual-regression, device-drag, or menu-hit-test
  coverage. No new dependencies beyond React, Base UI, Tailwind, and existing libraries.

## 13. HUMAN-CHECK list

- [ ] **Menu panel above the nav in a real browser.** With the panel open, confirm it sits
      above the nav, the nav is visible and receives taps (no scrim over it), the panel scrolls
      on short viewports, and Close/Escape/backdrop restore focus
      (`mobile-menu-sheet.tsx:22-24,93,121-168`).
- [ ] **Chart detail is nav-hidden and full-screen.** Confirm the nav disappears, the Trade
      main has no dead reserve, Back restores both, and the chart/book/account are not
      remounted (`mobile-shell.tsx:11-45`; `mobile-chart-focus.test.tsx:253-290`).
- [ ] **Sticky Buy/Sell offset.** Confirm the strip clears the home indicator/keyboard with no
      dead gap and no overlap with the sheet detent or account content (`mobile-asset-detail.tsx:41-47,173-200`).
- [ ] Five slots at 320/360/375/390/430px: labels fit, center tappable, no scroll, safe area; split stacks below 22rem.
- [ ] No mobile header; tablet/desktop shell choice, split, touch targets, and route state.
- [ ] Chart detail on a device: Back, sticky Buy/Sell, keyboard, no remount, chart tap path, fullscreen/`dvh`.
- [ ] Sheet drag/keyboard/dvh/reduced-motion: drag vs scroll, no trap, focus in/Tab/Escape/
      restore, visible-viewport resize, safe area, reduced-motion transitions.
- [ ] Desktop regression: trading layout, chart, order form, positions, and overlays unchanged;
      final full gate: all tests, typecheck, build, lint, then visual QA sign-off.
