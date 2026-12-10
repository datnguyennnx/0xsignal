import { createElement, lazy, Suspense, useCallback, useEffect } from "react";

import { useAppStore, CONNECT_WALLET_KEYS, type ConnectWalletKey } from "@/stores/use-app-store";

export { CONNECT_WALLET_KEYS, type ConnectWalletKey };

const loadConnectDialog = () => import("@/components/connect-wallet-dialog");

const ConnectWalletDialogLazy = lazy(async () => {
  const { ConnectWalletDialog } = await loadConnectDialog();
  return { default: ConnectWalletDialog };
});

export function warmConnectDialog(): void {
  void loadConnectDialog();
}

export function openConnectWallet(mountKey: ConnectWalletKey): void {
  useAppStore.getState().openConnectWallet(mountKey);
}

const claimedMounts = new Set<ConnectWalletKey>();

export function ConnectWalletMount({ mountKey }: { mountKey: ConnectWalletKey }) {
  useEffect(() => {
    if (!import.meta.env.PROD && claimedMounts.has(mountKey)) {
      throw new Error(`ConnectWalletMount: a second mount claims "${mountKey}"`);
    }
    claimedMounts.add(mountKey);
    return () => {
      claimedMounts.delete(mountKey);
    };
  }, [mountKey]);

  const open = useAppStore((s) => s.connectWalletOpen[mountKey] ?? false);
  const close = useCallback(() => {
    useAppStore.getState().closeConnectWallet(mountKey);
  }, [mountKey]);

  if (!open) return null;

  return createElement(
    Suspense,
    { fallback: null },
    createElement(ConnectWalletDialogLazy, {
      open: true,
      onOpenChange: (next: boolean) => {
        if (!next) close();
      },
    }),
  );
}
