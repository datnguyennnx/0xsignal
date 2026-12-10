import { useNavigate } from "react-router";

import { CONNECT_WALLET_KEYS, ConnectWalletMount } from "@/components/connect-wallet-loader";
import { WalletProvider, useWalletConnection } from "@/components/wallet-provider";
import { useAuthStore } from "@/stores/use-auth-store";
import { useAppStore } from "@/stores/use-app-store";
import { loginPath } from "@/lib/route-registry";
import { useApiConsoleView } from "../hooks/use-api-console-view";
import { useCredentialActions } from "../hooks/use-credential-actions";
import { ApiConsoleBody } from "./api-console-body";

function ApiConsoleWallet() {
  const openConnectWallet = useAppStore((s) => s.openConnectWallet);
  const { address, isConnected } = useWalletConnection();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const hasLinkedWallet = useAuthStore((s) => s.hasLinkedWallet);
  const hasUnverifiedWallet = useAuthStore((s) => s.hasUnverifiedWallet);
  const { linkWallet } = useCredentialActions();
  const navigate = useNavigate();
  const view = useApiConsoleView({ isConnected, isAuthenticated, hasLinkedWallet });

  return (
    <>
      <ApiConsoleBody
        view={view}
        isConnected={isConnected}
        address={address}
        needsReverification={hasUnverifiedWallet}
        onConnect={() => {
          openConnectWallet(CONNECT_WALLET_KEYS.settingsApiConsole);
        }}
        onSignIn={() => {
          void navigate(loginPath());
        }}
        onLinkWallet={() => {
          if (address !== undefined) void linkWallet(address);
        }}
      />

      <ConnectWalletMount mountKey={CONNECT_WALLET_KEYS.settingsApiConsole} />
    </>
  );
}

/** The wallet chunk loads only for this console, the one settings tab that signs. */
export function ApiConsole() {
  return (
    <WalletProvider>
      <ApiConsoleWallet />
    </WalletProvider>
  );
}
