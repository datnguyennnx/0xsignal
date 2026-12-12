import { PageShell } from "@/components/page-shell";
import { formatCompactUsd } from "@/core/utils/formatters";
import { PortfolioView } from "@/features/portfolio/components/portfolio-view";
import { MobilePortfolioView } from "@/features/portfolio/mobile/mobile-portfolio-view";
import { usePortfolioSummaryData } from "@/features/portfolio/hooks/use-portfolio-summary-data";
import { useFormFactor } from "@/lib/form-factor";

function PortfolioValueMetric() {
  const { perps, spot, state } = usePortfolioSummaryData(undefined, "month");
  if (state.status !== "ready") return null;

  const total = perps.accountValue === null ? null : perps.accountValue + (spot?.totalUsdc ?? 0);
  return <>{formatCompactUsd(total)}</>;
}

export function PortfolioPage() {
  const formFactor = useFormFactor();

  return (
    <PageShell title="Portfolio" variant="flow" metric={<PortfolioValueMetric />}>
      {formFactor === "expanded" ? <PortfolioView /> : <MobilePortfolioView />}
    </PageShell>
  );
}
