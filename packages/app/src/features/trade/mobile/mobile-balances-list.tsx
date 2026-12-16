import type { ReactNode } from "react";

import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCompactUsd } from "@/core/utils/formatters";
import { QUOTE_ASSET } from "@/core/utils/hyperliquid";

import type { BalanceTableBodyProps } from "../components/balance-table-sections";
import {
  FieldRow,
  PnLDisplay,
  PosDirLabel,
  resolveRowStatus,
} from "../components/shared-table-components";
import { derivePositionDisplay } from "../lib/position-display";

import { AccountSectionHeader, LIST_SKELETON_RESERVE_CLASS } from "./account-parts";

/** The desktop table's props: the mobile list cannot drift from the data it presents. */
export type MobileBalancesListProps = BalanceTableBodyProps;

type BalancePosition = BalanceTableBodyProps["positions"][number]["position"];

const ROOT_CLASS = "flex w-full min-w-0 flex-col gap-2";
const SECTION_CLASS = "flex w-full min-w-0 flex-col gap-1";
const ROWS_CLASS = "flex flex-col gap-1";
const LIST_CLASS = "flex w-full min-w-0 flex-col gap-1";
const CARD_CLASS = "flex flex-col gap-1.5 py-2 first:pt-0 last:pb-0";
const VALUE_CLASS = "type-data tabular-nums font-medium";
const COIN_CLASS = "type-control font-semibold text-foreground";

function SummaryField({ label, value }: { label: string; value: ReactNode }) {
  return <FieldRow label={label} value={value} valueClassName={VALUE_CLASS} />;
}

function SummaryPnl({ pnl }: { pnl: number }) {
  if (pnl === 0) return "—";
  return <span className={pnl >= 0 ? "text-gain" : "text-loss"}>{formatCompactUsd(pnl)}</span>;
}

function BalanceSummarySection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={`${label} balances`} className={SECTION_CLASS}>
      <AccountSectionHeader label={label} />
      <div className={ROWS_CLASS}>{children}</div>
    </section>
  );
}

function MobileBalanceCard({
  position,
  onSelectCoin,
}: {
  position: BalancePosition;
  onSelectCoin?: ((coin: string) => void) | undefined;
}) {
  const display = derivePositionDisplay(position, {
    markPrice: { kind: "none" },
    liquidation: "positive",
  });

  return (
    <article data-mobile-balance="" className={CARD_CLASS}>
      <header className="flex items-baseline justify-between gap-inline">
        {onSelectCoin === undefined ? (
          <span className={COIN_CLASS}>{position.coin}</span>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="auto"
            className={COIN_CLASS}
            onClick={() => {
              onSelectCoin?.(position.coin);
            }}
          >
            {position.coin}
          </Button>
        )}
        <span className="type-label font-medium">
          <PosDirLabel szi={position.szi} />
        </span>
      </header>

      <div className="flex flex-col">
        <FieldRow
          label="USDC Value"
          value={formatCompactUsd(display.netValue)}
          valueClassName={VALUE_CLASS}
        />
        <FieldRow
          label="PNL (ROE %)"
          value={
            display.unrealizedPnl === 0 ? (
              "—"
            ) : (
              <PnLDisplay usd={display.unrealizedPnl} pct={display.roePercent} />
            )
          }
          valueClassName={VALUE_CLASS}
        />
      </div>
    </article>
  );
}

const BALANCES_SKELETON_SECTIONS = [3, 4] as const;

function MobileBalancesSkeleton() {
  return (
    <div className={`${ROOT_CLASS} ${LIST_SKELETON_RESERVE_CLASS}`}>
      <output aria-live="polite" aria-busy="true" className="sr-only">
        Loading balances
      </output>
      {BALANCES_SKELETON_SECTIONS.map((rowCount) => (
        <div key={rowCount} className={SECTION_CLASS} aria-hidden="true">
          <div className="flex min-h-(--control-h) items-center">
            <Skeleton className="h-[1lh] w-16 type-label" />
          </div>
          <div className={ROWS_CLASS}>
            {Array.from({ length: rowCount }, (_, index) => (
              <div key={index} className="flex items-center justify-between py-1">
                <Skeleton className="h-[1lh] w-24 type-label" />
                <Skeleton className="h-[1lh] w-16 type-data" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function MobileBalancesList({
  isChLoading,
  isChError = false,
  onRetry,
  marginSummary,
  positions,
  usdcTotalBalance,
  usdcAvailableBalance,
  totalUnrealizedPnl,
  effectiveAccountTotal,
  effectiveAvailableBalance,
  onSelectCoin,
}: MobileBalancesListProps) {
  const hasSummary = marginSummary !== null && marginSummary !== undefined;
  const state = resolveRowStatus({
    isLoading: isChLoading,
    isError: isChError,
    rowCount: hasSummary ? 1 : 0,
  });

  if (state === "loading") {
    return <MobileBalancesSkeleton />;
  }

  if (state === "error") {
    return (
      <ErrorState
        title="Couldn't load balances"
        description="The balances request failed. Check your connection and try again."
        retryAction={onRetry}
        size="sm"
        className="py-4"
      />
    );
  }

  if (marginSummary === null || marginSummary === undefined) {
    return <EmptyState title="No balances for this account" className="min-h-0 py-4" />;
  }

  return (
    <div data-account-part="balances" className={ROOT_CLASS}>
      <BalanceSummarySection label={QUOTE_ASSET}>
        <SummaryField label="Total Balance" value={formatCompactUsd(usdcTotalBalance)} />
        <SummaryField label="Available Balance" value={formatCompactUsd(usdcAvailableBalance)} />
        <SummaryField label="Unrealized PNL" value={<SummaryPnl pnl={totalUnrealizedPnl} />} />
      </BalanceSummarySection>

      <BalanceSummarySection label="Account">
        <SummaryField
          label="Account Value"
          value={formatCompactUsd(Number(marginSummary.accountValue))}
        />
        <SummaryField
          label="Account Total Balance"
          value={formatCompactUsd(effectiveAccountTotal)}
        />
        <SummaryField
          label="Account Available Balance"
          value={formatCompactUsd(effectiveAvailableBalance)}
        />
        <SummaryField label="Unrealized PNL" value={<SummaryPnl pnl={totalUnrealizedPnl} />} />
      </BalanceSummarySection>

      {positions.length > 0 && (
        <section aria-label="Balances positions" className={SECTION_CLASS}>
          <AccountSectionHeader label="Positions" count={positions.length} />
          <div className={LIST_CLASS}>
            {positions.map(({ position }) => (
              <MobileBalanceCard
                key={position.coin}
                position={position}
                onSelectCoin={onSelectCoin}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
