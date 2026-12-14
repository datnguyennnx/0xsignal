import type { ReactNode } from "react";

import { cn } from "cn";
import { CONNECT_WALLET_KEYS, openConnectWallet } from "@/components/connect-wallet-loader";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Surface } from "@/components/surface/surface";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCompactUsd, formatSignedPercent, formatSize } from "@/core/utils/formatters";

import type { PositionRow } from "../components/positions-table";
import { resolveRowStatus } from "../components/shared-table-components";
import { useUserBalances, useWhaleBalances } from "../hooks/use-user-balances";
import { MobilePositionCard } from "./mobile-position-card";
import type { MobileAccountGate } from "./mobile-positions-tabs";

export type TpSlByCoin = Record<string, { tp: string | null; sl: string | null }>;

/** A label-left/value-right stack: hairlines separate rows, never a container. */
export const ACCOUNT_ROWS_CLASS = "flex w-full min-w-0 flex-col divide-y divide-border/30";

const SUMMARY_PLACEMENT = {
  inline: { label: "Info", section: "info" },
  detail: { label: "Unified Account", section: undefined },
} as const;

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

export function AccountSummary({
  readOnlyAddress,
  placement = "inline",
}: {
  readOnlyAddress?: string | undefined;
  placement?: "inline" | "detail" | undefined;
}) {
  const own = useUserBalances(readOnlyAddress === undefined);
  const whale = useWhaleBalances(readOnlyAddress);
  const { marginSummary, totalUnrealizedPnl } = readOnlyAddress === undefined ? own : whale;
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
        <Skeleton className="h-[1em] w-32" />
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

function AccountPositionSkeleton() {
  return (
    <div data-mobile-position className="flex flex-col gap-1.5 py-2 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between gap-inline">
        <Skeleton className="h-[1em] w-12" />
        <Skeleton className="h-[1em] w-8" />
      </div>
      <div className="flex flex-col gap-1">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="flex items-center justify-between gap-inline">
            <Skeleton className="h-[0.75em] w-10" />
            <Skeleton className="h-[0.75em] w-16" />
          </div>
        ))}
      </div>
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
    body = (
      <>
        <AccountPositionSkeleton />
        <AccountPositionSkeleton />
      </>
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
