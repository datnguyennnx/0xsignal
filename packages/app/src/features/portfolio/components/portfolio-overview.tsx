import { lazy, Suspense, useMemo, useState } from "react";
import { useLocation } from "react-router";
import { ErrorBoundary } from "@/components/error-boundary";
import { Region } from "@/components/region";
import { Surface } from "@/components/surface/surface";
import {
  CONNECT_WALLET_KEYS,
  openConnectWallet,
  warmConnectDialog,
} from "@/components/connect-wallet-loader";
import { Button } from "@/components/ui/button";
import { useOwnAddress } from "@/hooks/use-effective-address";
import { useAuthStore } from "@/stores/use-auth-store";
import { PortfolioSummaryCard } from "@/features/portfolio/components/portfolio-summary-card";
import { usePortfolio, useWhalePortfolio } from "@/features/portfolio/hooks/use-portfolio-data";
import {
  pnlValues,
  toPortfolioPanelState,
  type ChartView,
} from "@/features/portfolio/lib/pnl-series";
import { preloadPnlChart } from "@/features/portfolio/lib/preload-pnl-chart";

import { ChartSkeleton } from "./portfolio-chart-skeleton";
import { SURFACE } from "./portfolio-summary.constants";

type PortfolioPeriod = Parameters<typeof pnlValues>[2];

const PortfolioPnLChart = lazy(() =>
  preloadPnlChart().then((m) => ({ default: m.PortfolioPnLChart })),
);

interface PortfolioOverviewProps {
  readOnlyAddress?: string | undefined;
}

/**
 * Summary and chart for one account. The card state is decided here, above the
 * lazy boundary, so an empty or failed panel paints without the chart chunk.
 */
export function PortfolioOverview({ readOnlyAddress }: PortfolioOverviewProps) {
  const { pathname } = useLocation();
  const [period, setPeriod] = useState<PortfolioPeriod>("month");
  const [chartView, setChartView] = useState<ChartView>("account-value");
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  const isOwn = readOnlyAddress === undefined;
  const ownAddress = useOwnAddress();
  const ownPortfolio = usePortfolio(isOwn);
  const whalePortfolio = useWhalePortfolio(readOnlyAddress);
  const portfolioQuery = isOwn ? ownPortfolio : whalePortfolio;
  const { data: portfolio, isError, refetch } = portfolioQuery;
  const isPending =
    portfolioQuery.isLoading || (portfolioQuery.isPending && portfolioQuery.fetchStatus !== "idle");

  const values = useMemo(
    () => pnlValues(portfolio, chartView, period),
    [portfolio, chartView, period],
  );

  const needsSignIn = isOwn && ownAddress !== undefined && !isAuthenticated;

  if (needsSignIn) {
    return (
      <Surface surfaceRole="card" className={SURFACE}>
        <Region
          state={{ status: "empty", reason: "first-use" }}
          label="Portfolio sign-in"
          className="flex min-h-0 flex-1 flex-col gap-stack"
          empty={{
            title: "Sign in to view your portfolio",
            description: "Sign in to see your balances, positions, and PnL history.",
            action: (
              <Button
                variant="outline"
                onPointerDown={warmConnectDialog}
                onTouchStart={warmConnectDialog}
                onClick={() => {
                  openConnectWallet(CONNECT_WALLET_KEYS.portfolioPositions);
                }}
              >
                Sign In
              </Button>
            ),
          }}
        >
          {() => null}
        </Region>
      </Surface>
    );
  }

  const hasWallet = !isOwn || ownAddress !== undefined;
  const state = toPortfolioPanelState({
    hasWallet,
    isPending,
    isError,
    data: portfolio,
    values,
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-panel">
      <div className="lg:col-span-5">
        <ErrorBoundary resetKey={pathname}>
          <PortfolioSummaryCard
            readOnlyAddress={readOnlyAddress}
            period={period}
            onPeriodChange={setPeriod}
          />
        </ErrorBoundary>
      </div>
      <div className="lg:col-span-7">
        <ErrorBoundary resetKey={pathname}>
          <Surface surfaceRole="card" className={SURFACE}>
            <Region
              state={state}
              label="Portfolio PnL"
              className="flex min-h-0 flex-1 flex-col gap-stack"
              skeleton={<ChartSkeleton />}
              empty={{
                title: "No PnL history",
                description: isOwn
                  ? "Connect your wallet to see your PnL history."
                  : "This account has no PnL history for the selected range.",
              }}
              error={{
                title: "Unable to load PnL",
                description: isOwn
                  ? "Your PnL history could not be loaded. Please try again."
                  : "This account's PnL history could not be loaded. Please try again.",
                retry: () => {
                  void refetch();
                },
              }}
            >
              {() => (
                <Suspense fallback={<ChartSkeleton />}>
                  <PortfolioPnLChart
                    values={values}
                    chartView={chartView}
                    onChartViewChange={setChartView}
                    period={period}
                    onPeriodChange={setPeriod}
                  />
                </Suspense>
              )}
            </Region>
          </Surface>
        </ErrorBoundary>
      </div>
    </div>
  );
}
