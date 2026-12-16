import type { ReactNode } from "react";

import { cn } from "cn";
import {
  CONNECT_WALLET_KEYS,
  openConnectWallet,
  warmConnectDialog,
} from "@/components/connect-wallet-loader";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Surface } from "@/components/surface/surface";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCompactUsd, formatSignedPercent, formatSize } from "@/core/utils/formatters";

import type { PositionRow } from "../components/positions-table";
import { resolveRowStatus } from "../components/shared-table-components";
import { useUserBalances, useWhaleBalances, type UserBalances } from "../hooks/use-user-balances";
import { MobilePositionCard } from "./mobile-position-card";
import type { MobileAccountGate } from "./mobile-positions-tabs";

export type TpSlByCoin = Record<string, { tp: string | null; sl: string | null }>;

/** A label-left/value-right stack: spacing separates rows, never a container. */
export const ACCOUNT_ROWS_CLASS = "flex w-full min-w-0 flex-col gap-1";
export const LIST_SKELETON_RESERVE_CLASS = "min-h-[max(var(--panel-state-min-h),80dvh)]";

const SUMMARY_PLACEMENT = {
  inline: { label: "Info", section: "info" },
  detail: { label: "Unified Account", section: undefined },
} as const;
const SUMMARY_SKELETON_KEYS = ["portfolio-value", "unrealized-pnl", "ratio", "leverage"] as const;
const POSITION_SKELETON_FIELD_KEYS = ["size", "entry", "mark", "liq", "upnl", "tpsl"] as const;

function AccountStatSkeleton() {
  return (
    <div className="flex items-baseline justify-between gap-inline py-1.5">
      <Skeleton className="h-[1lh] w-24 type-label" />
      <Skeleton className="h-[1lh] w-16 type-data" />
    </div>
  );
}

export function AccountSectionHeader({
  label,
  count,
  action,
}: {
  label: string;
  count?: number | undefined;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-(--control-h) items-center justify-between gap-inline">
      <h3 className="type-label font-medium uppercase tracking-(--tracking-label) text-muted-foreground">
        {label}
        {count !== undefined && <span className="ml-1 tabular-nums">({count})</span>}
      </h3>
      {action}
    </div>
  );
}

export function AccountGateNotice({ gate }: { gate: MobileAccountGate }) {
  const needsWallet = gate === "connect";

  return (
    <Surface
      data-account-gate=""
      data-account-part="gate"
      surfaceRole="pane"
      className="flex flex-col gap-2 p-(--panel-pad)"
    >
      <p className="type-label leading-snug text-muted-foreground">
        {needsWallet
          ? "Connect a wallet to see balances, positions, and open orders."
          : "Sign in to view your positions, balances, and open orders."}
      </p>
      <Button
        type="button"
        variant="cta"
        className="w-full"
        onPointerDown={warmConnectDialog}
        onTouchStart={warmConnectDialog}
        onClick={() => {
          openConnectWallet(CONNECT_WALLET_KEYS.tradePositionManagement);
        }}
      >
        {needsWallet ? "Connect Wallet" : "Sign In"}
      </Button>
    </Surface>
  );
}

function AccountStat({
  label,
  value,
  valueClassName,
}: {
  label: string;
  value: ReactNode;
  valueClassName?: string | undefined;
}) {
  return (
    <div className="flex items-baseline justify-between gap-inline py-1.5">
      <dt className="type-label text-muted-foreground">{label}</dt>
      <dd className={cn("type-data font-medium tabular-nums", valueClassName)}>{value}</dd>
    </div>
  );
}

interface AccountSummaryProps {
  readOnlyAddress?: string | undefined;
  placement?: "inline" | "detail" | undefined;
  balances?: UserBalances | undefined;
}

export function AccountSummary({
  readOnlyAddress,
  placement = "inline",
  balances,
}: AccountSummaryProps) {
  if (balances === undefined) {
    return <ConnectedAccountSummary readOnlyAddress={readOnlyAddress} placement={placement} />;
  }
  return <AccountSummaryBody balances={balances} placement={placement} />;
}

function ConnectedAccountSummary({
  readOnlyAddress,
  placement,
}: {
  readOnlyAddress: string | undefined;
  placement: "inline" | "detail";
}) {
  const own = useUserBalances(readOnlyAddress === undefined);
  const whale = useWhaleBalances(readOnlyAddress);
  return (
    <AccountSummaryBody
      balances={readOnlyAddress === undefined ? own : whale}
      placement={placement}
    />
  );
}

function AccountSummaryBody({
  balances,
  placement,
}: {
  balances: UserBalances;
  placement: "inline" | "detail";
}) {
  const { marginSummary, totalUnrealizedPnl } = balances;
  const { label, section } = SUMMARY_PLACEMENT[placement];
  const accountValue = Number(marginSummary?.accountValue ?? 0);
  const accountRatio =
    accountValue > 0 ? (Number(marginSummary?.totalMarginUsed ?? 0) / accountValue) * 100 : 0;
  const accountLeverage =
    accountValue > 0 ? Number(marginSummary?.totalNtlPos ?? 0) / accountValue : 0;

  return (
    <section
      aria-label={label}
      data-account-section={section}
      data-account-part="summary"
      className="flex w-full min-w-0 flex-col gap-1"
    >
      <AccountSectionHeader label={label} />
      {marginSummary === undefined ? (
        <>
          <output aria-live="polite" aria-busy="true" className="sr-only">
            Loading account summary
          </output>
          <div aria-hidden="true" className={ACCOUNT_ROWS_CLASS}>
            {SUMMARY_SKELETON_KEYS.map((key) => (
              <AccountStatSkeleton key={key} />
            ))}
          </div>
        </>
      ) : (
        <dl className={ACCOUNT_ROWS_CLASS}>
          <AccountStat
            label="Portfolio Value"
            value={formatCompactUsd(accountValue)}
            valueClassName="text-foreground"
          />
          <AccountStat
            label="Unrealized PNL"
            value={formatCompactUsd(totalUnrealizedPnl)}
            valueClassName={totalUnrealizedPnl >= 0 ? "text-gain" : "text-loss"}
          />
          <AccountStat
            label="Account Ratio"
            value={formatSignedPercent(accountRatio)}
            valueClassName="text-foreground"
          />
          <AccountStat
            label="Account Leverage"
            value={`${formatSize(accountLeverage)}x`}
            valueClassName="text-foreground"
          />
        </dl>
      )}
    </section>
  );
}

function AccountPositionSkeleton({ showActions }: { showActions: boolean }) {
  return (
    <div
      data-mobile-position
      aria-hidden="true"
      className="flex flex-col gap-1.5 py-2 first:pt-0 last:pb-0"
    >
      <div className="flex items-baseline justify-between gap-inline">
        <Skeleton className="h-[1lh] w-12 type-control" />
        <Skeleton className="h-[1lh] w-8 type-label" />
      </div>
      <dl className="flex flex-col gap-1">
        {POSITION_SKELETON_FIELD_KEYS.map((field) => (
          <div key={field} className="flex items-baseline justify-between gap-inline py-1">
            <Skeleton className="h-[1lh] w-16 type-label" />
            <Skeleton className="h-[1lh] w-20 type-data" />
          </div>
        ))}
      </dl>
      {showActions ? (
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <Skeleton className="h-(--action-h) rounded-control" />
          <Skeleton className="h-(--action-h) rounded-control" />
        </div>
      ) : null}
    </div>
  );
}

interface AccountPositionListProps {
  positions: PositionRow[];
  tpSlByCoin: TpSlByCoin;
  isLoading: boolean;
  isError: boolean;
  readOnly: boolean;
  onRetry: () => void;
  onCloseMarket?: ((coin: string, size: string, isLong: boolean) => void) | undefined;
  onCloseLimit?:
    | ((position: { coin: string; sz: number; isLong: boolean; markPx: number }) => void)
    | undefined;
}

export function AccountPositionList({
  positions,
  tpSlByCoin,
  isLoading,
  isError,
  readOnly,
  onRetry,
  onCloseMarket,
  onCloseLimit,
}: AccountPositionListProps) {
  const state = resolveRowStatus({
    isLoading,
    isError,
    rowCount: positions.length,
  });

  let body: ReactNode;
  if (state === "loading") {
    const showActions = !readOnly && (onCloseMarket !== undefined || onCloseLimit !== undefined);
    body = (
      <div className={`flex flex-col ${LIST_SKELETON_RESERVE_CLASS}`}>
        <output aria-live="polite" aria-busy="true" className="sr-only">
          Loading positions
        </output>
        <AccountPositionSkeleton showActions={showActions} />
        <AccountPositionSkeleton showActions={showActions} />
      </div>
    );
  } else if (state === "error") {
    body = (
      <ErrorState
        title="Couldn't load positions"
        description="The positions request failed. Check your connection and try again."
        retryAction={onRetry}
        size="sm"
        className="py-4"
      />
    );
  } else if (state === "empty") {
    body = (
      <EmptyState
        title="No open positions"
        description="Open a position to see it here."
        className="min-h-0 py-4"
      />
    );
  } else {
    body = positions.map(({ position }) => (
      <MobilePositionCard
        key={position.coin}
        position={position}
        tpSl={tpSlByCoin[position.coin]}
        readOnly={readOnly}
        onCloseMarket={onCloseMarket}
        onCloseLimit={onCloseLimit}
      />
    ));
  }

  return (
    <div data-account-part="positions" className={ACCOUNT_ROWS_CLASS}>
      {body}
    </div>
  );
}
