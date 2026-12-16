import { formatCompactUsd, formatSignedPercent, formatSize } from "@/core/utils/formatters";
import { Skeleton } from "@/components/ui/skeleton";
import { Region } from "@/components/region";
import { cn } from "cn";
import { useUserBalances } from "../hooks/use-user-balances";
import { FieldRow } from "./shared-table-components";

/** Loaded rows stack with this gap; the skeleton uses it so the height matches. */
const STACK = "flex flex-col gap-1";

/** Loaded rows and skeletons share this box, so both resolve to the same height. */
const ROW = "flex items-center justify-between py-1";

const SKELETON_ROW_KEYS = ["value", "pnl", "ratio", "leverage"];

/** Each block sits in the same line box as the text it replaces. */
function AccountSummarySkeleton() {
  return (
    <>
      <output aria-live="polite" aria-busy="true" className="sr-only">
        Loading account
      </output>
      <div aria-hidden="true" className={STACK}>
        <div className={ROW}>
          <span className="type-label">
            <Skeleton className="inline-block h-[1lh] w-24 align-baseline" />
          </span>
        </div>
        {SKELETON_ROW_KEYS.map((key) => (
          <div key={key} className={ROW}>
            <span className="type-label">
              <Skeleton className="inline-block h-[1lh] w-20 align-baseline" />
            </span>
            <span className="type-data">
              <Skeleton className="inline-block h-[1lh] w-14 align-baseline" />
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

export function UnifiedAccountSummary() {
  const { marginSummary, totalUnrealizedPnl, state, refetch } = useUserBalances();

  const resolvedState =
    state.status === "ready" && marginSummary === undefined
      ? ({ status: "empty", reason: "first-use" } as const)
      : state;

  return (
    <Region
      state={resolvedState}
      label="Unified account"
      skeleton={<AccountSummarySkeleton />}
      error={{
        title: "Couldn't load account",
        description: "Check your connection and try again.",
        retry: refetch,
      }}
      empty={{
        title: "No account connected",
        description: "Connect a wallet to see your unified account.",
      }}
    >
      {(data) => {
        const summary = data.marginSummary;
        if (summary === undefined) return null;

        const accountValue = Number(summary.accountValue);
        const totalNtlPos = Number(summary.totalNtlPos);
        const totalMarginUsed = Number(summary.totalMarginUsed);

        const accountRatio = accountValue > 0 ? (totalMarginUsed / accountValue) * 100 : 0;
        const accountLeverage = accountValue > 0 ? totalNtlPos / accountValue : 0;
        const pnlClass = totalUnrealizedPnl >= 0 ? "text-gain" : "text-loss";

        return (
          <div className={STACK}>
            <div className={ROW}>
              <span className="type-label font-medium uppercase tracking-(--tracking-label) text-muted-foreground">
                Unified Account
              </span>
            </div>

            <FieldRow
              label="Portfolio Value"
              value={formatCompactUsd(accountValue)}
              valueClassName="type-data tabular-nums text-foreground"
            />

            <FieldRow
              label="Unrealized PNL"
              value={formatCompactUsd(totalUnrealizedPnl)}
              valueClassName={cn("type-data tabular-nums", pnlClass)}
            />

            <FieldRow
              label="Account Ratio"
              value={formatSignedPercent(accountRatio)}
              valueClassName="type-data tabular-nums text-foreground"
            />

            <FieldRow
              label="Account Leverage"
              value={`${formatSize(accountLeverage)}x`}
              valueClassName="type-data tabular-nums text-foreground"
            />
          </div>
        );
      }}
    </Region>
  );
}
