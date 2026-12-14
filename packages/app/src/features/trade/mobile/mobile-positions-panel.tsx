import { useMemo } from "react";
import { ChevronRight } from "lucide-react";
import type { OpenOrder } from "@0xsignal/shared";

import { CONNECT_WALLET_KEYS, ConnectWalletMount } from "@/components/connect-wallet-loader";
import { ErrorState } from "@/components/error-state";
import { Surface } from "@/components/surface/surface";
import { Skeleton } from "@/components/ui/skeleton";
import { useOwnAddress } from "@/hooks/use-effective-address";
import { useWhaleOpenOrders } from "@/features/portfolio/hooks/use-portfolio-data";
import { useAuthStore } from "@/stores/use-auth-store";

import type { PositionRow } from "../components/positions-table";
import { usePositionManagementData } from "../hooks/use-position-management-data";
import { useOpenOrders } from "../hooks/use-user-data";
import { buildTpSlByCoinMap } from "../utils/trigger-utils";

import {
  ACCOUNT_ROWS_CLASS,
  AccountGateNotice,
  AccountPositionList,
  AccountSectionHeader,
  AccountSummary,
  type TpSlByCoin,
} from "./account-parts";
import { MobileAccountDetail } from "./mobile-account-detail";
import { resolveMobileAccountGate } from "./mobile-account-model";
import { OpenOrderColumnHeader, OpenOrderSideCell } from "./mobile-open-orders-list";
import {
  OPEN_ORDER_GRID_CLASS,
  OPEN_ORDER_NUMERIC_CELL_CLASS,
  deriveOpenOrderAmounts,
} from "./open-order-rows";
import type { MobileAccountEntry } from "./mobile-positions-tabs";
import { useAccountView } from "./use-account-view";

const SECTIONS_CLASS = "flex w-full min-w-0 flex-col gap-3 pb-4";
// One content block owns the whole stack: the pane supplies fill, edge light and lift, so no
// section needs a border of its own.
const PANEL_CLASS = "flex w-full min-w-0 flex-col gap-4 p-(--panel-pad)";
const SECTION_CLASS = "flex w-full min-w-0 flex-col gap-1";
const ROW_CLASS = "flex w-full min-w-0 items-baseline justify-between gap-inline py-1.5";
const HISTORY_CLASS =
  "hit-area focus-ring press inline-flex self-start items-center gap-0.5 type-label font-medium text-muted-foreground underline underline-offset-4";

function RowSkeleton({ rows }: { rows: number }) {
  return (
    <div className={ACCOUNT_ROWS_CLASS}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={ROW_CLASS}>
          <Skeleton className="h-[1em] w-12" />
          <Skeleton className="h-[1em] w-20" />
        </div>
      ))}
    </div>
  );
}

function OpenOrdersSection({
  orders,
  isLoading,
  isError,
  onRetry,
  count,
}: {
  orders: readonly OpenOrder[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  count: number | undefined;
}) {
  return (
    <section data-account-section="open-orders" aria-label="Open Orders" className={SECTION_CLASS}>
      <AccountSectionHeader label="Open Orders" count={count} />
      {isLoading ? (
        <RowSkeleton rows={2} />
      ) : isError ? (
        <ErrorState
          title="Couldn't load open orders"
          description="The open orders request failed. Check your connection and try again."
          retryAction={onRetry}
          size="sm"
          className="py-4"
        />
      ) : orders.length === 0 ? (
        <p className="type-label text-muted-foreground">No open orders.</p>
      ) : (
        <div className="flex w-full min-w-0 flex-col gap-1">
          <OpenOrderColumnHeader />
          <div className={ACCOUNT_ROWS_CLASS}>
            {orders.map((order) => {
              const { sizeText, priceText } = deriveOpenOrderAmounts(order);
              return (
                <div
                  key={`${order.oid}-${order.coin}`}
                  className={`${OPEN_ORDER_GRID_CLASS} py-1.5`}
                >
                  <span className="truncate type-data font-medium text-foreground">
                    {order.coin}
                  </span>
                  <OpenOrderSideCell side={order.side} />
                  <span className={OPEN_ORDER_NUMERIC_CELL_CLASS}>{sizeText}</span>
                  <span className={OPEN_ORDER_NUMERIC_CELL_CLASS}>{priceText}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

function AssetsSection({
  positions,
  tpSlByCoin,
  isLoading,
  isError,
  onRetry,
  count,
}: {
  positions: PositionRow[];
  tpSlByCoin: TpSlByCoin;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  count: number | undefined;
}) {
  return (
    <section data-account-section="assets" aria-label="Assets" className={SECTION_CLASS}>
      <AccountSectionHeader label="Assets" count={count} />
      <AccountPositionList
        positions={positions}
        tpSlByCoin={tpSlByCoin}
        isLoading={isLoading}
        isError={isError}
        readOnly
        onRetry={onRetry}
      />
    </section>
  );
}

function AccountSections({
  readOnlyAddress,
  onOpen,
}: {
  readOnlyAddress: string | undefined;
  onOpen: (entry: MobileAccountEntry) => void;
}) {
  const { readOnly, positions, isChLoading, isChError, retryPositions, tabCounts } =
    usePositionManagementData(readOnlyAddress);
  const ownOpenOrders = useOpenOrders(!readOnly);
  const whaleOpenOrders = useWhaleOpenOrders(readOnlyAddress);
  const orders = readOnly ? whaleOpenOrders : ownOpenOrders;
  const openOrders = useMemo(() => orders.data ?? [], [orders.data]);
  const tpSlByCoin = useMemo(() => buildTpSlByCoinMap(openOrders), [openOrders]);

  return (
    <Surface
      as="section"
      surfaceRole="pane"
      aria-label="Account"
      data-account-block=""
      className={PANEL_CLASS}
    >
      <OpenOrdersSection
        orders={openOrders}
        isLoading={orders.isLoading}
        isError={orders.isError}
        onRetry={() => {
          void orders.refetch();
        }}
        count={tabCounts.openOrders}
      />
      <AssetsSection
        positions={positions}
        tpSlByCoin={tpSlByCoin}
        isLoading={isChLoading}
        isError={isChError}
        onRetry={() => {
          void retryPositions();
        }}
        count={tabCounts.positions}
      />
      <AccountSummary readOnlyAddress={readOnlyAddress} />
      <button
        type="button"
        className={HISTORY_CLASS}
        onClick={() => {
          onOpen("history");
        }}
      >
        History
        <ChevronRight aria-hidden="true" className="size-3.5" />
      </button>
    </Surface>
  );
}

export function MobileAccountSections({
  readOnlyAddress,
  onOpen,
}: {
  readOnlyAddress?: string | undefined;
  onOpen: (entry: MobileAccountEntry) => void;
}) {
  const ownAddress = useOwnAddress();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const gate = resolveMobileAccountGate(readOnlyAddress, ownAddress, isAuthenticated);
  const account = useAccountView({ onOpen });

  return (
    <div data-account-sections="" className={SECTIONS_CLASS}>
      {gate === null ? (
        <AccountSections
          readOnlyAddress={readOnlyAddress}
          onOpen={(entry) => {
            account.open(entry);
          }}
        />
      ) : (
        <AccountGateNotice gate={gate} />
      )}
      <ConnectWalletMount mountKey={CONNECT_WALLET_KEYS.tradePositionManagement} />
    </div>
  );
}

export function MobilePositionsPanel({
  readOnlyAddress,
}: {
  readOnlyAddress?: string | undefined;
} = {}) {
  const account = useAccountView();

  if (account.entry !== null) {
    return (
      <MobileAccountDetail
        entry={account.entry}
        readOnlyAddress={readOnlyAddress}
        onBack={() => {
          account.close();
        }}
      />
    );
  }

  return (
    <MobileAccountSections
      readOnlyAddress={readOnlyAddress}
      onOpen={(entry) => {
        account.open(entry);
      }}
    />
  );
}
