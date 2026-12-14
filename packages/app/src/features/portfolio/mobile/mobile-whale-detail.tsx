import { useLocation } from "react-router";

import { ErrorBoundary } from "@/components/error-boundary";
import { MobileBackHeader } from "@/components/mobile/mobile-back-header";
import { truncateAddress } from "@/core/utils/address";
import { PortfolioOverview } from "@/features/portfolio/components/portfolio-overview";
import { MobilePositionsPanel } from "@/features/trade/mobile/mobile-positions-panel";

const SECTION_LABEL =
  "type-label font-medium uppercase tracking-(--tracking-label) text-muted-foreground";
const READ_ONLY_BADGE =
  "inline-flex h-control-chip shrink-0 items-center rounded-[calc(var(--radius-panel)-0.5rem)] border border-border/60 px-(--control-gap) type-label font-medium text-muted-foreground";

/**
 * The chart controls stay intrinsic and quiet inside the card: the segmented keeps its capsule
 * track and marks the selected segment with a content tint instead of a glass pill, while the
 * period select takes the card radius minus the inset.
 */
const CHART_CONTROL_FIT =
  "[&_[data-slot=segmented-indicator]]:hidden " +
  "[&_[data-segmented-value]]:rounded-full [&_[data-segmented-value]]:bg-none! " +
  "[&_[data-segmented-value]]:bg-transparent! [&_[data-segmented-value]]:shadow-none! " +
  "[&_[data-segmented-value][data-active]]:bg-(--selected-fill)! " +
  "[&_[data-shape=rect]]:rounded-[calc(var(--radius-panel)-var(--panel-pad))]! " +
  "[&_[data-slot=badge]]:rounded-[calc(var(--radius-panel)-var(--panel-pad))]! " +
  "[&_[data-mobile-position]_a]:inline-flex [&_[data-mobile-position]_a]:items-center " +
  "[--press-scale:0.96]";

/* The mobile shell already pads the route for the status bar, so the page bleeds back out of it and
   the band carries that inset itself; the body re-applies the page gutter and rhythm. The header
   scrolls away instead of pinning, so it never covers the summary or chart controls, and the body's
   tail reserves the floating nav's band so its last row always clears it. */
const PAGE_CLASS =
  "-mx-[var(--app-page-pad)] -mt-[max(0.75rem,env(safe-area-inset-top))] flex min-w-0 flex-col";
const HEADER_CLASS =
  "h-auto min-h-[48px] px-[var(--app-page-pad)] pt-[max(0.25rem,env(safe-area-inset-top,0px))] pb-1";
const BODY_CLASS = `flex min-w-0 flex-col gap-section px-[var(--app-page-pad)] pt-panel pb-(--mobile-scroll-pad) ${CHART_CONTROL_FIT}`;

interface MobileWhaleDetailProps {
  readonly address: string;
  readonly onBack: () => void;
}

/** A third party's portfolio on compact screens: address header, summary, then read-only account data. */
export function MobileWhaleDetail({ address, onBack }: MobileWhaleDetailProps) {
  const { pathname } = useLocation();

  return (
    <div data-testid="mobile-whale-detail-page" className={PAGE_CLASS}>
      <MobileBackHeader
        title="Whale portfolio"
        onBack={onBack}
        sticky={false}
        className={HEADER_CLASS}
        titleClassName="text-(length:--text-title-lg)"
      />

      <div className={BODY_CLASS}>
        <section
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
        </section>

        <section
          aria-labelledby="mobile-whale-overview-heading"
          className="flex flex-col gap-inline"
        >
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
    </div>
  );
}
