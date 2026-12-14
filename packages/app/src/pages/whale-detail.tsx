import { useCallback } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router";
import { PageShell } from "@/components/page-shell";
import { isValidAddress } from "@/core/utils/address";
import { useWhaleStreamBridge } from "@/features/portfolio/hooks/use-portfolio-data";
import { PortfolioWhaleView } from "@/features/portfolio/components/portfolio-whale-view";
import { MobileWhaleDetail } from "@/features/portfolio/mobile/mobile-whale-detail";
import { useFormFactor } from "@/lib/form-factor";

/**
 * Read-only portfolio for a third-party wallet. The address comes from the route
 * and is passed down as a prop; it is never written to a store or an auth call.
 */
export function WhaleDetailPage() {
  const { address } = useParams<{ address: string }>();
  const selected = address !== undefined && isValidAddress(address) ? address : undefined;
  const formFactor = useFormFactor();
  const navigate = useNavigate();
  const { key: historyKey } = useLocation();

  useWhaleStreamBridge(selected);

  // An installed PWA can open this route with no history to pop, so fall back to the list.
  const goBack = useCallback(() => {
    if (historyKey === "default") {
      void navigate("/whales", { replace: true });
      return;
    }
    void navigate(-1);
  }, [historyKey, navigate]);

  if (selected === undefined) return <Navigate to="/whales" replace />;

  if (formFactor === "expanded") {
    return (
      <PageShell title="Whale portfolio" variant="fill">
        <PortfolioWhaleView address={selected} />
      </PageShell>
    );
  }

  return <MobileWhaleDetail address={selected} onBack={goBack} />;
}
