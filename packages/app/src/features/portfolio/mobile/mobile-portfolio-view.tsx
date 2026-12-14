import { useLocation } from "react-router";

import { ErrorBoundary } from "@/components/error-boundary";
import { CONNECT_WALLET_KEYS, ConnectWalletMount } from "@/components/connect-wallet-loader";
import { PortfolioOverview } from "@/features/portfolio/components/portfolio-overview";
import { MobilePositionsPanel } from "@/features/trade/mobile/mobile-positions-panel";

const SECTION_LABEL =
  "type-label font-medium uppercase tracking-(--tracking-label) text-muted-foreground";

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

/** The connected wallet on compact screens: summary first, then the account stack. */
export function MobilePortfolioView() {
  const { pathname } = useLocation();

  return (
    <div
      data-testid="mobile-portfolio-page"
      className={`flex min-w-0 flex-col gap-section pb-(--mobile-scroll-pad) ${CHART_CONTROL_FIT}`}
    >
      <section
        aria-labelledby="mobile-portfolio-overview-heading"
        className="flex flex-col gap-inline"
      >
        <h2 id="mobile-portfolio-overview-heading" className={SECTION_LABEL}>
          Overview
        </h2>
        <PortfolioOverview />
      </section>

      <section
        aria-labelledby="mobile-portfolio-positions-heading"
        className="flex flex-col gap-inline"
      >
        <h2 id="mobile-portfolio-positions-heading" className={SECTION_LABEL}>
          Positions
        </h2>
        <ErrorBoundary resetKey={pathname}>
          <MobilePositionsPanel />
        </ErrorBoundary>
      </section>

      {/* The overview's sign-in action opens this key; the mobile page is its single mount. */}
      <ConnectWalletMount mountKey={CONNECT_WALLET_KEYS.portfolioPositions} />
    </div>
  );
}
