import {
  createElement,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";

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

  const open = useAppStore((s) => s.connectWalletOpen[mountKey] ?? false);
  const close = useCallback(() => {
    useAppStore.getState().closeConnectWallet(mountKey);
  }, [mountKey]);

  if (!owns || !open) return null;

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
