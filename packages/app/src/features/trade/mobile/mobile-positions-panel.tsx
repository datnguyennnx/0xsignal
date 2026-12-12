import { useMemo } from "react";
import type { OpenOrder } from "@0xsignal/shared";

import { CONNECT_WALLET_KEYS, ConnectWalletMount } from "@/components/connect-wallet-loader";
import { ErrorState } from "@/components/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPrice, formatSize } from "@/core/utils/formatters";
import { useOwnAddress } from "@/hooks/use-effective-address";
import { useWhaleOpenOrders } from "@/features/portfolio/hooks/use-portfolio-data";
import { useAuthStore } from "@/stores/use-auth-store";

import type { PositionRow } from "../components/positions-table";
import { usePositionManagementData } from "../hooks/use-position-management-data";
import { useOpenOrders } from "../hooks/use-user-data";
import { buildTpSlByCoinMap } from "../utils/trigger-utils";

import {
  AccountGateNotice,
  AccountPositionList,
  AccountSummary,
  type TpSlByCoin,
} from "./account-parts";
import { MobileAccountDetail } from "./mobile-account-detail";
import { resolveMobileAccountGate } from "./mobile-account-model";
import type { MobileAccountEntry } from "./mobile-positions-tabs";
import { useAccountView } from "./use-account-view";

const SECTION_CLASS = "flex w-full min-w-0 flex-col gap-1.5";
const SECTION_HEADING_CLASS =
  "type-label font-medium uppercase tracking-(--tracking-label) text-muted-foreground";
const ROW_CLASS =
  "flex items-center justify-between gap-inline border-b border-border/40 py-1.5 last:border-0";
const HISTORY_CLASS =
  "hit-area focus-ring press self-start type-label font-medium text-muted-foreground underline underline-offset-4";

function SectionHeading({ label, count }: { label: string; count?: number | undefined }) {
  return (
    <h3 className={SECTION_HEADING_CLASS}>
      {label}
      {count !== undefined && <span className="ml-1 tabular-nums">({count})</span>}
    </h3>
  );
}

function RowSkeleton({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col">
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
      <SectionHeading label="Open Orders" count={count} />
      {isLoading ? (
        <RowSkeleton rows={2} />
      ) : isError ? (
        <ErrorState
          title="Couldn't load open orders"
          description="The open orders request failed. Check your connection and try again."
          retryAction={onRetry}
          size="sm"
          className="py-6"
        />
      ) : orders.length === 0 ? (
        <p className="type-label text-muted-foreground">No open orders.</p>
      ) : (
        <ul className="flex flex-col">
          {orders.map((order) => (
            <li key={`${order.oid}-${order.coin}`} className={ROW_CLASS}>
              <span className="type-data font-medium">{order.coin}</span>
              <span className="type-label text-muted-foreground">
                {order.side === "B" ? "Buy" : "Sell"} {formatSize(Number(order.sz))}
              </span>
              <span className="type-data tabular-nums">{formatPrice(Number(order.limitPx))}</span>
            </li>
          ))}
        </ul>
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
      <SectionHeading label="Assets" count={count} />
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
    <>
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
      </button>
    </>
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
    <div data-account-sections="" className="flex w-full min-w-0 flex-col gap-4">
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
