import { useLocation, useNavigate } from "react-router";
import { ErrorBoundary } from "@/components/error-boundary";
import { Region } from "@/components/region";
import { Surface } from "@/components/surface/surface";
import { Button } from "@/components/ui/button";
import { CONNECT_WALLET_KEYS, ConnectWalletMount } from "@/components/connect-wallet-loader";
import { WalletProvider } from "@/components/wallet-provider";
import { useOwnAddress } from "@/hooks/use-effective-address";
import { loginPath, useAuthStore } from "@/stores/use-auth-store";
import { PositionManagement } from "@/features/trade/components/position-management";
import { POSITION_PANEL_FLOW_CLASS } from "@/features/trade/components/position-management-model";
import { PositionsConnectAction } from "@/features/trade/components/balance-table-sections";
import { POSITIONS_EMPTY_COPY } from "@/features/trade/components/balance-table-model";
import { PortfolioOverview } from "@/features/portfolio/components/portfolio-overview";

const POSITIONS_EMPTY = {
  status: "empty",
  reason: "first-use",
} as const;

/** The connected wallet's portfolio: summary, chart, and the actionable position stack. */
export function PortfolioView() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const address = useOwnAddress();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  return (
    <>
      <PortfolioOverview />

      {address === undefined ? (
        <Surface surfaceRole="card" radius="panel" className={POSITION_PANEL_FLOW_CLASS}>
          <Region
            state={POSITIONS_EMPTY}
            label="Position management"
            className="contents"
            empty={{
              ...POSITIONS_EMPTY_COPY,
              action: <PositionsConnectAction context={CONNECT_WALLET_KEYS.portfolioPositions} />,
            }}
          >
            {() => null}
          </Region>
        </Surface>
      ) : isAuthenticated ? (
        <ErrorBoundary resetKey={pathname}>
          <WalletProvider>
            <PositionManagement variant="flow" />
          </WalletProvider>
        </ErrorBoundary>
      ) : (
        <Surface surfaceRole="card" radius="panel" className={POSITION_PANEL_FLOW_CLASS}>
          <Region
            state={POSITIONS_EMPTY}
            label="Position management"
            className="contents"
            empty={{
              title: "Sign in to view your positions",
              description: "Sign in to see your balances, positions, and open orders.",
              action: (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    void navigate(loginPath());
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
      )}

      {address === undefined && (
        <ConnectWalletMount mountKey={CONNECT_WALLET_KEYS.portfolioPositions} />
      )}
    </>
  );
}
