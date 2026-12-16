import { type ReactNode, useEffect, useMemo, useRef } from "react";
import type { HistoricalOrderEntry } from "@0xsignal/shared";

import { useCoinContextPanel } from "@/components/app-side-panel";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { MobilePageFrame } from "@/components/mobile/mobile-page-frame";
import { Surface } from "@/components/surface/surface";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import { WalletProvider } from "@/components/wallet-provider";
import { CONNECT_WALLET_KEYS, ConnectWalletMount } from "@/components/connect-wallet-loader";
import { useOwnAddress } from "@/hooks/use-effective-address";
import { usePagination } from "@/hooks/use-pagination";
import {
  useWhaleClearinghouseState,
  useWhaleFills,
  useWhaleHistoricalOrders,
  useWhaleOpenOrders,
} from "@/features/portfolio/hooks/use-portfolio-data";
import { useMobileChrome } from "@/layouts/mobile/mobile-shell";
import type { AsyncStatus } from "@/lib/async-state";
import { useAuthStore } from "@/stores/use-auth-store";

import { CancelAllDialog } from "../components/cancel-all-dialog";
import { CloseLimitModal } from "../components/close-limit-modal";
import {
  DirDisplay,
  DirLabel,
  FieldRow,
  resolveRowStatus,
} from "../components/shared-table-components";
import { TwapContent } from "../components/twap-content";
import { useHyperliquidMeta } from "../hooks/use-hyperliquid-meta";
import { usePositionActions } from "../hooks/use-position-actions";
import {
  type PositionManagementHookData,
  type PositionOpenOrdersQuery,
  type PositionTabCounts,
  usePositionManagementData,
} from "../hooks/use-position-management-data";
import { usePositionModalsState } from "../hooks/use-position-modals-state";
import { useUserBalances, useWhaleBalances, type UserBalances } from "../hooks/use-user-balances";
import {
  useClearinghouseState,
  useHistoricalOrders,
  useOpenOrders,
  useUserFills,
} from "../hooks/use-user-data";
import { buildTpSlByCoinMap } from "../utils/trigger-utils";

import {
  AccountGateNotice,
  AccountPositionList,
  AccountSummary,
  LIST_SKELETON_RESERVE_CLASS,
} from "./account-parts";
import { MOBILE_ACCOUNT_ENTRY_VIEW, resolveMobileAccountGate } from "./mobile-account-model";
import { MobileBalancesList } from "./mobile-balances-list";
import { MobileFundingHistoryList } from "./mobile-funding-history-list";
import { MobileOpenOrdersList } from "./mobile-open-orders-list";
import { deriveOrderHistoryFields, keyedOrderRows } from "./mobile-order-rows";
import {
  type MobileAccountEntry,
  type MobileAccountGate,
  type MobilePositionTabValue,
  MobilePositionsTabs,
} from "./mobile-positions-tabs";
import { MobileTradeHistoryList } from "./mobile-trade-history-list";
import { type AccountViewController, useAccountView } from "./use-account-view";

const MOBILE_CARD_CLASS = "flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0";
const MOBILE_HEADER_CLASS = "flex items-baseline justify-between gap-inline";
const MOBILE_META_CLASS = "type-label tabular-nums text-muted-foreground";
const MOBILE_VALUE_CLASS = "type-data tabular-nums font-medium";
/* The pushed account scrolls to the nav band instead of an ad-hoc 2rem: the last open-order row
   (and the pagination under it) clears the floating nav even when the chrome returns. */
const TAB_BODY_CLASS =
  "flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-3 pt-2 pb-(--mobile-scroll-pad)";
const TAB_PANEL_CLASS = "flex w-full min-w-0 flex-col p-(--panel-pad)";

function AccountPageFrame({
  onBack,
  readOnly,
  view,
  children,
}: {
  onBack: () => void;
  readOnly: boolean;
  view: MobilePositionTabValue;
  children: ReactNode;
}) {
  return (
    <MobilePageFrame
      title="Account"
      onBack={onBack}
      scroll={false}
      rootData={{
        "data-mobile-account-detail": "",
        "data-account-view": view,
      }}
      actions={
        readOnly ? (
          <span className="shrink-0 type-label font-medium text-muted-foreground">Read only</span>
        ) : undefined
      }
    >
      {children}
      <ConnectWalletMount mountKey={CONNECT_WALLET_KEYS.tradePositionManagement} />
    </MobilePageFrame>
  );
}

function AccountTabStrip({ counts }: { counts?: PositionTabCounts | undefined }) {
  return (
    <div className="shrink-0 px-3">
      <MobilePositionsTabs counts={counts} />
    </div>
  );
}

const ORDER_HISTORY_SKELETON_FIELDS = [
  "status",
  "type",
  "size",
  "filled-size",
  "price",
  "value",
  "reduce-only",
  "trigger",
] as const;

function MobileListSkeleton() {
  return (
    <div className={`flex flex-col ${LIST_SKELETON_RESERVE_CLASS}`}>
      <output aria-live="polite" aria-busy="true" className="sr-only">
        Loading order history
      </output>
      {[0, 1, 2].map((row) => (
        <article key={row} className={MOBILE_CARD_CLASS} aria-hidden="true">
          <header className={MOBILE_HEADER_CLASS}>
            <span className="flex min-w-0 items-baseline gap-2">
              <Skeleton className="h-[1lh] w-12 type-control" />
              <Skeleton className="h-[1lh] w-16 type-label" />
            </span>
            <Skeleton className="h-[1lh] w-20 type-label" />
          </header>
          <div className="flex flex-col">
            {ORDER_HISTORY_SKELETON_FIELDS.map((field) => (
              <div key={field} className="flex items-center justify-between py-1">
                <Skeleton className="h-[1lh] w-16 type-label" />
                <Skeleton className="h-[1lh] w-20 type-data" />
              </div>
            ))}
          </div>
        </article>
      ))}
    </div>
  );
}

function MobileListState({
  state,
  onRetry,
  emptyTitle,
  errorTitle,
  errorDescription,
}: {
  state: AsyncStatus;
  onRetry: () => void;
  emptyTitle: string;
  errorTitle: string;
  errorDescription: string;
}) {
  if (state === "loading") return <MobileListSkeleton />;
  if (state === "error") {
    return (
      <ErrorState
        title={errorTitle}
        description={errorDescription}
        retryAction={onRetry}
        size="sm"
        className="py-6"
      />
    );
  }
  return <EmptyState title={emptyTitle} />;
}

interface MobileBalancesProps {
  readOnlyAddress: string | undefined;
  balances?: UserBalances | undefined;
  isChLoading?: boolean | undefined;
  isChError?: boolean | undefined;
  onRetry?: (() => void) | undefined;
}

interface MobileBalancesViewProps {
  readOnlyAddress: string | undefined;
  balances: UserBalances;
  isChLoading: boolean;
  isChError: boolean;
  onRetry: () => void;
}

function MobileBalancesView({
  readOnlyAddress,
  balances,
  isChLoading,
  isChError,
  onRetry,
}: MobileBalancesViewProps) {
  const { openCoin } = useCoinContextPanel();

  return (
    <MobileBalancesList
      isChLoading={isChLoading || balances.isChLoading}
      isChError={isChError}
      onRetry={onRetry}
      marginSummary={balances.marginSummary}
      positions={balances.positions}
      usdcTotalBalance={balances.usdcTotalBalance}
      usdcAvailableBalance={balances.usdcAvailableBalance}
      totalUnrealizedPnl={balances.totalUnrealizedPnl}
      effectiveAccountTotal={balances.effectiveAccountTotal}
      effectiveAvailableBalance={balances.effectiveAvailableBalance}
      onSelectCoin={readOnlyAddress === undefined ? undefined : openCoin}
    />
  );
}

function ConnectedMobileBalances({ readOnlyAddress }: { readOnlyAddress: string | undefined }) {
  const readOnly = readOnlyAddress !== undefined;
  const ownBalances = useUserBalances(!readOnly);
  const whaleBalances = useWhaleBalances(readOnlyAddress);
  const ownCh = useClearinghouseState(!readOnly);
  const whaleCh = useWhaleClearinghouseState(readOnlyAddress);
  const balances = readOnly ? whaleBalances : ownBalances;
  const { isError, refetch } = readOnly ? whaleCh : ownCh;

  return (
    <MobileBalancesView
      readOnlyAddress={readOnlyAddress}
      balances={balances}
      isChLoading={balances.isChLoading}
      isChError={isError}
      onRetry={() => {
        void refetch();
      }}
    />
  );
}

function MobileBalances({
  readOnlyAddress,
  balances,
  isChLoading,
  isChError,
  onRetry,
}: MobileBalancesProps) {
  if (
    balances === undefined ||
    isChLoading === undefined ||
    isChError === undefined ||
    onRetry === undefined
  ) {
    return <ConnectedMobileBalances readOnlyAddress={readOnlyAddress} />;
  }
  return (
    <MobileBalancesView
      readOnlyAddress={readOnlyAddress}
      balances={balances}
      isChLoading={isChLoading}
      isChError={isChError}
      onRetry={onRetry}
    />
  );
}

function MobileTradeHistory({ readOnlyAddress }: { readOnlyAddress: string | undefined }) {
  const readOnly = readOnlyAddress !== undefined;
  const own = useUserFills(!readOnly);
  const whale = useWhaleFills(readOnlyAddress);
  const { data, isLoading, isError, refetch } = readOnly ? whale : own;
  const paginated = usePagination(data ?? [], 20);

  return (
    <MobileTradeHistoryList
      fills={paginated.pageData}
      isLoading={isLoading}
      isError={isError}
      onRetry={() => {
        void refetch();
      }}
      pager={{
        currentPage: paginated.currentPage,
        totalPages: paginated.totalPages,
        totalItems: paginated.totalItems,
        pageSize: paginated.pageSize,
        onPageChange: paginated.setPage,
        onPageSizeChange: paginated.setPageSize,
      }}
    />
  );
}

function MobileOrderHistoryCard({ entry }: { entry: HistoricalOrderEntry }) {
  const order = entry.order;
  const fields = deriveOrderHistoryFields(entry);

  return (
    <article className={MOBILE_CARD_CLASS}>
      <header className={MOBILE_HEADER_CLASS}>
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="type-control font-medium text-foreground">{order.coin}</span>
          {fields.showsDirection ? (
            <DirDisplay dir={order.dir} />
          ) : (
            <DirLabel side={order.side} reduceOnly={order.reduceOnly} />
          )}
        </span>
        <span className={MOBILE_META_CLASS}>{fields.timeText}</span>
      </header>

      <div className="flex flex-col">
        <FieldRow label="Status" value={fields.statusText} valueClassName={MOBILE_VALUE_CLASS} />
        <FieldRow label="Type" value={fields.orderType} valueClassName={MOBILE_VALUE_CLASS} />
        <FieldRow label="Size" value={fields.sizeText} valueClassName={MOBILE_VALUE_CLASS} />
        {fields.filledSizeText !== null && (
          <FieldRow
            label="Filled Size"
            value={fields.filledSizeText}
            valueClassName={MOBILE_VALUE_CLASS}
          />
        )}
        <FieldRow label="Price" value={fields.priceText} valueClassName={MOBILE_VALUE_CLASS} />
        <FieldRow
          label="Order Value"
          value={fields.orderValue}
          valueClassName={MOBILE_VALUE_CLASS}
        />
        <FieldRow
          label="Reduce Only"
          value={fields.reduceOnlyText}
          valueClassName={MOBILE_VALUE_CLASS}
        />
        <FieldRow label="Trigger" value={fields.triggerText} valueClassName={MOBILE_VALUE_CLASS} />
      </div>
    </article>
  );
}

function MobileOrderHistory({ readOnlyAddress }: { readOnlyAddress: string | undefined }) {
  const readOnly = readOnlyAddress !== undefined;
  const own = useHistoricalOrders(!readOnly);
  const whale = useWhaleHistoricalOrders(readOnlyAddress);
  const { data, isLoading, isError, refetch } = readOnly ? whale : own;
  const paginated = usePagination(data ?? [], 20);
  const rows = useMemo(() => keyedOrderRows(paginated.pageData), [paginated.pageData]);
  const state = resolveRowStatus({ isLoading, isError, rowCount: rows.length });

  return (
    <>
      {state === "ready" ? (
        <div data-account-part="order-history" className="flex w-full min-w-0 flex-col">
          {rows.map(({ entry, key }) => (
            <MobileOrderHistoryCard key={key} entry={entry} />
          ))}
        </div>
      ) : (
        <MobileListState
          state={state}
          onRetry={() => {
            void refetch();
          }}
          emptyTitle="No order history yet — submitted orders appear here"
          errorTitle="Couldn't load order history"
          errorDescription="The historical-orders request failed. Check your connection and try again."
        />
      )}
      <Pagination
        currentPage={paginated.currentPage}
        totalPages={paginated.totalPages}
        totalItems={paginated.totalItems}
        pageSize={paginated.pageSize}
        onPageChange={paginated.setPage}
        onPageSizeChange={paginated.setPageSize}
      />
    </>
  );
}

function GatedAccountDetail({
  entry,
  gate,
  onBack,
}: {
  entry: MobileAccountEntry;
  gate: MobileAccountGate;
  onBack: () => void;
}) {
  return (
    <AccountPageFrame onBack={onBack} readOnly={false} view={MOBILE_ACCOUNT_ENTRY_VIEW[entry]}>
      <div className="px-3 pt-2">
        <AccountGateNotice gate={gate} />
      </div>
    </AccountPageFrame>
  );
}

interface ConnectedAccountDetailProps {
  entry: MobileAccountEntry;
  account: AccountViewController;
  readOnlyAddress: string | undefined;
  onBack: () => void;
}

interface ConnectedAccountDetailBodyProps extends ConnectedAccountDetailProps {
  management: PositionManagementHookData;
  openOrdersQuery: PositionOpenOrdersQuery;
}

function ConnectedAccountDetailBody({
  entry,
  account,
  readOnlyAddress,
  onBack,
  management,
  openOrdersQuery,
}: ConnectedAccountDetailBodyProps) {
  const {
    readOnly,
    signingDisabled,
    positions,
    isChLoading,
    isChError,
    retryPositions,
    tabCounts,
    openOrdersCount,
    balances,
  } = management;

  const openOrders = openOrdersQuery.data;
  const openOrdersPage = usePagination(openOrders ?? [], 20);
  const tpSlByCoin = useMemo(() => buildTpSlByCoinMap(openOrders), [openOrders]);

  const {
    handleCancelOrder,
    handleCancelAllConfirm: cancelAllConfirmed,
    handleCloseMarket,
    submitCloseLimit,
    isCancelPending,
    isPlacePending,
  } = usePositionActions({ signingDisabled });

  const activeView = account.view ?? MOBILE_ACCOUNT_ENTRY_VIEW[entry];
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const {
    closeLimitPosition,
    setCloseLimitPosition,
    cancelAllDialogOpen,
    setCancelAllDialogOpen,
    handleCloseLimitConfirm,
    handleCancelAllConfirm,
  } = usePositionModalsState({ submitCloseLimit, cancelAllConfirmed });

  const { getPrecision } = useHyperliquidMeta();
  const closeLimitSzDecimals =
    closeLimitPosition === null ? 4 : getPrecision(closeLimitPosition.coin).szDecimals;

  const handleViewChange = (value: unknown): void => {
    if (!account.select(value)) return;
    bodyRef.current?.scrollTo({ top: 0 });
  };

  const positionsList = (
    <Surface surfaceRole="pane" className={TAB_PANEL_CLASS}>
      <AccountPositionList
        positions={positions}
        tpSlByCoin={tpSlByCoin}
        isLoading={isChLoading}
        isError={isChError}
        readOnly={readOnly}
        onRetry={() => {
          void retryPositions();
        }}
        onCloseMarket={readOnly ? undefined : handleCloseMarket}
        onCloseLimit={readOnly ? undefined : setCloseLimitPosition}
      />
    </Surface>
  );

  return (
    <AccountPageFrame onBack={onBack} readOnly={readOnly} view={activeView}>
      <Tabs
        value={activeView}
        onValueChange={handleViewChange}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        <AccountTabStrip counts={tabCounts} />
        <div ref={bodyRef} className={TAB_BODY_CLASS}>
          <Surface surfaceRole="pane" className={TAB_PANEL_CLASS}>
            <AccountSummary
              readOnlyAddress={readOnlyAddress}
              placement="detail"
              balances={balances}
            />
          </Surface>

          <div className="flex min-h-0 flex-col">
            {activeView === "balances" && (
              <MobileBalances
                readOnlyAddress={readOnlyAddress}
                balances={balances}
                isChLoading={isChLoading}
                isChError={isChError}
                onRetry={() => {
                  void retryPositions();
                }}
              />
            )}
            {activeView === "positions" && positionsList}
            {activeView === "open-orders" && (
              <>
                <MobileOpenOrdersList
                  openOrders={openOrdersPage.pageData}
                  isLoading={management.isOoLoading || openOrdersQuery.isLoading}
                  isError={openOrdersQuery.isError}
                  onRetry={() => {
                    void openOrdersQuery.refetch();
                  }}
                  onCancelOrder={handleCancelOrder}
                  onCancelAll={() => {
                    setCancelAllDialogOpen(true);
                  }}
                  isCancelPending={isCancelPending}
                  orderCount={openOrdersCount}
                  readOnly={readOnly}
                />
                <Pagination
                  currentPage={openOrdersPage.currentPage}
                  totalPages={openOrdersPage.totalPages}
                  totalItems={openOrdersPage.totalItems}
                  pageSize={openOrdersPage.pageSize}
                  onPageChange={openOrdersPage.setPage}
                  onPageSizeChange={openOrdersPage.setPageSize}
                />
              </>
            )}
            {activeView === "twap" && <TwapContent readOnly={readOnly} />}
            {activeView === "trade-history" && (
              <MobileTradeHistory readOnlyAddress={readOnlyAddress} />
            )}
            {activeView === "funding-history" && (
              <MobileFundingHistoryList readOnlyAddress={readOnlyAddress} />
            )}
            {activeView === "order-history" && (
              <MobileOrderHistory readOnlyAddress={readOnlyAddress} />
            )}
          </div>
        </div>
      </Tabs>

      <CancelAllDialog
        open={cancelAllDialogOpen}
        onOpenChange={setCancelAllDialogOpen}
        orderCount={openOrdersCount}
        onConfirm={handleCancelAllConfirm}
        isPending={isCancelPending}
      />

      <CloseLimitModal
        isOpen={closeLimitPosition !== null}
        onClose={() => {
          setCloseLimitPosition(null);
        }}
        position={closeLimitPosition}
        szDecimals={closeLimitSzDecimals}
        onConfirmLimitClose={handleCloseLimitConfirm}
        isPending={isPlacePending}
      />
    </AccountPageFrame>
  );
}

function ConnectedAccountDetailFallback({
  management,
  ...props
}: ConnectedAccountDetailProps & { management: PositionManagementHookData }) {
  const ownOpenOrders = useOpenOrders(!management.readOnly);
  const whaleOpenOrders = useWhaleOpenOrders(props.readOnlyAddress);
  const orders = management.readOnly ? whaleOpenOrders : ownOpenOrders;
  return (
    <ConnectedAccountDetailBody
      {...props}
      management={management}
      openOrdersQuery={{
        data: orders.data,
        isLoading: orders.isLoading,
        isError: orders.isError,
        refetch: orders.refetch,
      }}
    />
  );
}

function ConnectedAccountDetail(props: ConnectedAccountDetailProps) {
  const management = usePositionManagementData(props.readOnlyAddress);
  if (management.openOrders === undefined) {
    return <ConnectedAccountDetailFallback {...props} management={management} />;
  }
  return (
    <ConnectedAccountDetailBody
      {...props}
      management={management}
      openOrdersQuery={management.openOrders}
    />
  );
}

function useAccountChrome(): void {
  const { setHidden } = useMobileChrome();

  useEffect(() => {
    setHidden(true);
    return () => {
      setHidden(false);
    };
  }, [setHidden]);
}

export function MobileAccountDetail({
  entry,
  readOnlyAddress,
  onBack,
}: {
  entry: MobileAccountEntry;
  readOnlyAddress: string | undefined;
  onBack: () => void;
}) {
  const ownAddress = useOwnAddress();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const gate = resolveMobileAccountGate(readOnlyAddress, ownAddress, isAuthenticated);
  const account = useAccountView({ entry, onClose: onBack });

  useAccountChrome();

  if (gate !== null) {
    return (
      <GatedAccountDetail
        entry={entry}
        gate={gate}
        onBack={() => {
          account.close();
        }}
      />
    );
  }

  return (
    <WalletProvider>
      <ConnectedAccountDetail
        entry={entry}
        account={account}
        readOnlyAddress={readOnlyAddress}
        onBack={() => {
          account.close();
        }}
      />
    </WalletProvider>
  );
}
