import { type ReactNode, useEffect, useMemo, useRef } from "react";

import { MobilePageFrame } from "@/components/mobile/mobile-page-frame";
import { Pagination } from "@/components/ui/pagination";
import { Tabs } from "@/components/ui/tabs";
import { WalletProvider } from "@/components/wallet-provider";
import { CONNECT_WALLET_KEYS, ConnectWalletMount } from "@/components/connect-wallet-loader";
import { useOwnAddress } from "@/hooks/use-effective-address";
import { usePagination } from "@/hooks/use-pagination";
import { useUserFunding } from "@/hooks/use-user-funding";
import { useWhaleFunding, useWhaleOpenOrders } from "@/features/portfolio/hooks/use-portfolio-data";
import { useMobileChrome } from "@/layouts/mobile/mobile-shell";
import { useAuthStore } from "@/stores/use-auth-store";

import { CancelAllDialog } from "../components/cancel-all-dialog";
import { CloseLimitModal } from "../components/close-limit-modal";
import { FundingHistoryTable } from "../components/funding-history-table";
import { OpenOrdersTab } from "../components/open-orders-tab";
import { BalancesTab, OrderHistoryTab, TradeHistoryTab } from "../components/position-tabs";
import { resolveRowStatus } from "../components/shared-table-components";
import { TwapContent } from "../components/twap-content";
import { useHyperliquidMeta } from "../hooks/use-hyperliquid-meta";
import { usePositionActions } from "../hooks/use-position-actions";
import {
  type PositionTabCounts,
  usePositionManagementData,
} from "../hooks/use-position-management-data";
import { usePositionModalsState } from "../hooks/use-position-modals-state";
import { useOpenOrders } from "../hooks/use-user-data";
import { buildTpSlByCoinMap } from "../utils/trigger-utils";

import { AccountGateNotice, AccountPositionList, AccountSummary } from "./account-parts";
import { MOBILE_ACCOUNT_ENTRY_VIEW, resolveMobileAccountGate } from "./mobile-account-model";
import {
  type MobileAccountEntry,
  type MobileAccountGate,
  type MobilePositionTabValue,
  MobilePositionsTabs,
} from "./mobile-positions-tabs";
import { type AccountViewController, useAccountView } from "./use-account-view";

const noop = (): void => undefined;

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
      className="bg-(--surface-canvas)"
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
    <div className="shrink-0 border-b border-border/60 px-3">
      <MobilePositionsTabs counts={counts} />
    </div>
  );
}

function MobileFundingHistory({ readOnlyAddress }: { readOnlyAddress?: string | undefined }) {
  const readOnly = readOnlyAddress !== undefined;
  const own = useUserFunding(undefined, undefined, !readOnly);
  const whale = useWhaleFunding(readOnlyAddress);
  const { data: funding, isLoading, isError } = readOnly ? whale : own;
  const paginated = usePagination(funding ?? [], 20);
  const tableOwnsPagination =
    resolveRowStatus({ isLoading, isError, rowCount: funding?.length ?? 0 }) === "ready";

  return (
    <>
      <FundingHistoryTable readOnlyAddress={readOnlyAddress} />
      {!tableOwnsPagination && (
        <Pagination
          currentPage={paginated.currentPage}
          totalPages={paginated.totalPages}
          totalItems={paginated.totalItems}
          pageSize={paginated.pageSize}
          onPageChange={paginated.setPage}
          onPageSizeChange={paginated.setPageSize}
        />
      )}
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
      <div className="px-3">
        <AccountGateNotice gate={gate} />
      </div>
    </AccountPageFrame>
  );
}

function ConnectedAccountDetail({
  entry,
  account,
  readOnlyAddress,
  onBack,
}: {
  entry: MobileAccountEntry;
  account: AccountViewController;
  readOnlyAddress: string | undefined;
  onBack: () => void;
}) {
  const {
    readOnly,
    signingDisabled,
    positions,
    isChLoading,
    isChError,
    retryPositions,
    tabCounts,
    openOrdersCount,
  } = usePositionManagementData(readOnlyAddress);

  const ownOpenOrders = useOpenOrders(!readOnly);
  const whaleOpenOrders = useWhaleOpenOrders(readOnlyAddress);
  const openOrders = readOnly ? whaleOpenOrders.data : ownOpenOrders.data;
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
  );

  return (
    <AccountPageFrame onBack={onBack} readOnly={readOnly} view={activeView}>
      <Tabs
        value={activeView}
        onValueChange={handleViewChange}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        <AccountTabStrip counts={tabCounts} />
        <div
          ref={bodyRef}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-3 pb-8"
        >
          <AccountSummary readOnlyAddress={readOnlyAddress} placement="detail" />

          <div className="flex min-h-0 flex-col pt-1">
            {activeView === "balances" && <BalancesTab readOnlyAddress={readOnlyAddress} />}
            {activeView === "positions" && positionsList}
            {activeView === "open-orders" && (
              <OpenOrdersTab
                readOnlyAddress={readOnlyAddress}
                onCancelOrder={handleCancelOrder}
                onViewTpSl={noop}
                onCancelAll={() => {
                  setCancelAllDialogOpen(true);
                }}
                isCancelPending={isCancelPending}
              />
            )}
            {activeView === "twap" && <TwapContent readOnly={readOnly} />}
            {activeView === "trade-history" && (
              <TradeHistoryTab readOnlyAddress={readOnlyAddress} />
            )}
            {activeView === "funding-history" && (
              <MobileFundingHistory readOnlyAddress={readOnlyAddress} />
            )}
            {activeView === "order-history" && (
              <OrderHistoryTab readOnlyAddress={readOnlyAddress} />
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
