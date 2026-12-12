import { useLocation } from "react-router";

import { ErrorBoundary } from "@/components/error-boundary";
import { truncateAddress } from "@/core/utils/address";
import { PortfolioOverview } from "@/features/portfolio/components/portfolio-overview";
import { MobilePositionsPanel } from "@/features/trade/mobile/mobile-positions-panel";

const SECTION_LABEL =
  "type-label font-medium uppercase tracking-(--tracking-label) text-muted-foreground";
const READ_ONLY_BADGE =
  "inline-flex h-control-chip shrink-0 items-center rounded-[calc(var(--radius-panel)-0.5rem)] border border-border/60 px-(--control-gap) type-label font-medium text-muted-foreground";

/**
 * The chart header shares one row; equal segments ellipsize instead of widening the card.
 * Card padding is the inset, so controls inside it take the card radius minus that inset.
 */
const CHART_CONTROL_FIT =
  "[&_[data-slot=segmented]]:min-w-0 [&_[data-slot=segmented]]:flex-1 [&_[data-segmented-value]]:min-w-0 [&_[data-segmented-value]]:flex-1 [&_[data-segmented-value]]:px-1 " +
  "[&_[data-segmented-value]>span]:whitespace-normal " +
  "[&_[data-slot=segmented]]:[--r-cap:calc(var(--radius-panel)-var(--panel-pad))] " +
  "[&_[data-shape=rect]]:rounded-[calc(var(--radius-panel)-var(--panel-pad))]! " +
  "[&_[data-slot=badge]]:rounded-[calc(var(--radius-panel)-var(--panel-pad))]! " +
  "[&_[data-mobile-position]_a]:inline-flex [&_[data-mobile-position]_a]:items-center " +
  "[--press-scale:0.96]";

/** A third party's portfolio on compact screens: address header, summary, then read-only account data. */
export function MobileWhaleDetail({ address }: { address: string }) {
  const { pathname } = useLocation();

  return (
    <div
      data-testid="mobile-whale-detail-page"
      className={`flex min-w-0 flex-col gap-section ${CHART_CONTROL_FIT}`}
    >
      <header
        aria-label="Whale account"
        className="flex items-center justify-between gap-inline rounded-panel border border-border/60 px-panel py-2"
      >
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className={SECTION_LABEL}>Account</span>
          <span className="truncate type-data tabular-nums text-foreground" title={address}>
            {truncateAddress(address)}
          </span>
        </div>
        <span className={READ_ONLY_BADGE}>Read only</span>
      </header>

      <section aria-labelledby="mobile-whale-overview-heading" className="flex flex-col gap-inline">
        <h2 id="mobile-whale-overview-heading" className={SECTION_LABEL}>
          Overview
        </h2>
        <PortfolioOverview readOnlyAddress={address} />
      </section>

      <section
        aria-labelledby="mobile-whale-positions-heading"
        className="flex flex-col gap-inline"
      >
        <h2 id="mobile-whale-positions-heading" className={SECTION_LABEL}>
          Positions
        </h2>
        <ErrorBoundary resetKey={pathname}>
          <MobilePositionsPanel readOnlyAddress={address} />
        </ErrorBoundary>
      </section>
    </div>
  );
}
