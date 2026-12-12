import { useLocation } from "react-router";

import { ErrorBoundary } from "@/components/error-boundary";
import { CONNECT_WALLET_KEYS, ConnectWalletMount } from "@/components/connect-wallet-loader";
import { PortfolioOverview } from "@/features/portfolio/components/portfolio-overview";
import { MobilePositionsPanel } from "@/features/trade/mobile/mobile-positions-panel";

const SECTION_LABEL =
  "type-label font-medium uppercase tracking-(--tracking-label) text-muted-foreground";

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

/** The connected wallet on compact screens: summary first, then the account stack. */
export function MobilePortfolioView() {
  const { pathname } = useLocation();

  return (
    <div
      data-testid="mobile-portfolio-page"
      className={`flex min-w-0 flex-col gap-section ${CHART_CONTROL_FIT}`}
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
