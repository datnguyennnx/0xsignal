import type { PortfolioPeriod } from "../utils/constants";

interface PortfolioSummaryHeaderProps {
  selectedPeriod: PortfolioPeriod;
  onPeriodChange: (period: PortfolioPeriod) => void;
}

/** Summary card label row; the PnL chart owns the shared timeframe control. */
export function PortfolioSummaryHeader(_props: PortfolioSummaryHeaderProps) {
  return (
    <span className="type-data font-medium tracking-(--tracking-label) text-foreground">
      Perps + Spot + Vaults
    </span>
  );
}
