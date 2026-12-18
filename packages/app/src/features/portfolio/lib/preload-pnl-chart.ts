import { preloadPrefixFor } from "@/lib/route-manifest";
import { hasWalletSession } from "@/lib/wallet-session";

type PnlChartModule = typeof import("../components/portfolio-pnl-chart");

export class PreloadSkipped extends Error {
  constructor() {
    super("Skipped the PnL chart chunk: there is no wallet session on a non-read-only route.");
    this.name = "PreloadSkipped";
  }
}

let rechartsModule: Promise<typeof import("recharts")> | undefined;

/** One module promise shared by the preload warmer and the chart component's `use()`. */
export function loadRecharts(): Promise<typeof import("recharts")> {
  return (rechartsModule ??= import("recharts"));
}

/** The whale detail route plots a third party's history, so it needs the chunk with no session. */
function isReadOnlyChartRoute(): boolean {
  return (
    typeof window !== "undefined" &&
    preloadPrefixFor(window.location.pathname)?.page === "whale-detail"
  );
}

/**
 * The lazy `PortfolioPnLChart` loader. Nothing calls it at module evaluation:
 * the overview renders the empty, loading, and error branches from its own
 * chunk, so the chart code is requested only when there is a series to draw.
 * A disconnected wallet has no own chart, so the skip settles as a typed
 * rejection instead of a pending promise that would hang the caller.
 */
export const preloadPnlChart = (): Promise<PnlChartModule> => {
  if (!hasWalletSession() && !isReadOnlyChartRoute()) {
    return Promise.reject(new PreloadSkipped());
  }

  void loadRecharts();
  return import("../components/portfolio-pnl-chart");
};
