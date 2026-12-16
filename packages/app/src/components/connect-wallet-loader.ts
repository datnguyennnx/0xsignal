import { createElement, useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { ConnectWalletLoadingShell } from "@/components/connect-wallet-loading";
import { requestWalletRuntime, scheduleIdlePrewarm } from "@/components/wallet-runtime";
import { useAppStore, CONNECT_WALLET_KEYS, type ConnectWalletKey } from "@/stores/use-app-store";

export { CONNECT_WALLET_KEYS, type ConnectWalletKey };

type ConnectWalletDialogModule = typeof import("@/components/connect-wallet-dialog");
type ConnectWalletDialogComponent = ConnectWalletDialogModule["ConnectWalletDialog"];

let loadedDialog: ConnectWalletDialogComponent | null = null;
let dialogPromise: Promise<ConnectWalletDialogModule> | null = null;
const dialogListeners = new Set<() => void>();

function loadConnectDialog(): Promise<ConnectWalletDialogModule> {
  dialogPromise ??= import("@/components/connect-wallet-dialog").then(
    (module) => {
      loadedDialog = module.ConnectWalletDialog;
      for (const listener of dialogListeners) listener();
      return module;
    },
    (error: unknown) => {
      dialogPromise = null;
      throw error;
    },
  );
  return dialogPromise;
}

const loadConnectPanels = () => import("@/components/connect-wallet-panels");

function subscribeLoadedDialog(listener: () => void): () => void {
  dialogListeners.add(listener);
  return () => {
    dialogListeners.delete(listener);
  };
}

function loadedDialogSnapshot(): ConnectWalletDialogComponent | null {
  return loadedDialog;
}

export function warmConnectDialog(): void {
  requestWalletRuntime();
  void loadConnectDialog().catch(() => null);
  void loadConnectPanels().catch(() => null);
}

export function openConnectWallet(mountKey: ConnectWalletKey): void {
  warmConnectDialog();
  useAppStore.getState().openConnectWallet(mountKey);
}

/**
 * The first live mount of a key renders the dialog; later mounts wait their turn so an
 * accidental duplicate shows one dialog instead of throwing or stacking two.
 */
const claimedMounts = new Map<ConnectWalletKey, symbol[]>();
const claimListeners = new Set<() => void>();

function notifyClaims(): void {
  for (const listener of claimListeners) listener();
}

function claimMount(mountKey: ConnectWalletKey, owner: symbol): void {
  const owners = claimedMounts.get(mountKey) ?? [];
  if (owners.includes(owner)) return;
  claimedMounts.set(mountKey, [...owners, owner]);
  notifyClaims();
}

function releaseMount(mountKey: ConnectWalletKey, owner: symbol): void {
  const owners = claimedMounts.get(mountKey);
  if (owners === undefined) return;
  const remaining = owners.filter((candidate) => candidate !== owner);
  if (remaining.length === owners.length) return;
  if (remaining.length === 0) claimedMounts.delete(mountKey);
  else claimedMounts.set(mountKey, remaining);
  notifyClaims();
}

const ownsMount = (mountKey: ConnectWalletKey, owner: symbol): boolean =>
  claimedMounts.get(mountKey)?.[0] === owner;

function subscribeClaims(listener: () => void): () => void {
  claimListeners.add(listener);
  return () => {
    claimListeners.delete(listener);
  };
}

export function ConnectWalletMount({ mountKey }: { mountKey: ConnectWalletKey }) {
  const [owner] = useState(() => Symbol(mountKey));
  const Dialog = useSyncExternalStore(subscribeLoadedDialog, loadedDialogSnapshot, () => null);

  const owns = useSyncExternalStore(
    subscribeClaims,
    () => ownsMount(mountKey, owner),
    () => false,
  );

  useEffect(() => {
    claimMount(mountKey, owner);
    return () => {
      releaseMount(mountKey, owner);
    };
  }, [mountKey, owner]);

  useEffect(() => scheduleIdlePrewarm(warmConnectDialog), []);

  const open = useAppStore((s) => s.connectWalletOpen[mountKey] ?? false);
  const close = useCallback(() => {
    useAppStore.getState().closeConnectWallet(mountKey);
  }, [mountKey]);

  useEffect(() => {
    if (!owns || !open || Dialog !== null) return;
    void loadConnectDialog().catch(() => null);
  }, [Dialog, open, owns]);

  if (!owns || !open) return null;
  if (Dialog === null) return createElement(ConnectWalletLoadingShell);

  return createElement(Dialog, {
    open: true,
    onOpenChange: (next: boolean) => {
      if (!next) close();
    },
  });
}
