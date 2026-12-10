import { useEffect, useRef, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { useConnect, useConnectors, useSignMessage } from "wagmi";

import {
  getWalletAvailability,
  walletIdForConnector,
  type ConnectStatus,
  type WalletId,
} from "@/components/connect-wallet-utils";
import { ApiError, UnauthenticatedError } from "@/lib/api-error";
import { linkWalletWithSignature } from "@/services/wallet/link";
import { useAuthStore } from "@/stores/use-auth-store";

type StatusChange = (status: ConnectStatus) => void;
type SignChallengeMessage = Parameters<typeof linkWalletWithSignature>[1];
type LinkOutcome = "linked" | "unauthenticated" | "failed";

let pendingLinkAddress: string | null = null;
const pendingLinkListeners = new Set<() => void>();

function setPendingLinkAddress(address: string | null): void {
  pendingLinkAddress = address;
  for (const listener of pendingLinkListeners) listener();
}

function subscribePendingLink(listener: () => void): () => void {
  pendingLinkListeners.add(listener);
  return () => {
    pendingLinkListeners.delete(listener);
  };
}

function pendingLinkSnapshot(): string | null {
  return pendingLinkAddress;
}

export function usePendingWalletLink(): string | null {
  return useSyncExternalStore(subscribePendingLink, pendingLinkSnapshot, pendingLinkSnapshot);
}

export function clearPendingWalletLink(): void {
  if (pendingLinkAddress !== null) setPendingLinkAddress(null);
}

async function linkConnectedWallet(
  address: string,
  signMessage: SignChallengeMessage,
): Promise<LinkOutcome> {
  try {
    await linkWalletWithSignature(address, signMessage);
    return "linked";
  } catch (error) {
    if (error instanceof UnauthenticatedError) return "unauthenticated";
    if (error instanceof ApiError && error.status === 409) return "linked";
    return "failed";
  }
}

function requireSignIn(address: string): void {
  setPendingLinkAddress(address);
  useAuthStore.getState().setToken(null);
  useAuthStore.getState().setUser(null);
}

function reportLinkFailure(): void {
  toast.error("Wallet ownership verification failed", {
    description: "Sign the message in your wallet to prove you own it, then try again.",
  });
}

export function useWalletConnect(onStatusChange?: StatusChange) {
  const refreshWalletStatus = useAuthStore((s) => s.refreshWalletStatus);
  const { mutateAsync: signMessageAsync } = useSignMessage();
  const connectors = useConnectors();

  const { mutate, isPending } = useConnect({
    mutation: {
      onError: (err, variables) => {
        console.error("[Wallet] Connection failed:", err);
        const connector = variables.connector;
        const wallet = typeof connector === "function" ? null : walletIdForConnector(connector);
        if (wallet !== null) onStatusChange?.({ kind: "error", wallet });
        toast.error("Wallet connection failed", {
          description: "Check your wallet and try again.",
        });
      },
      onSuccess: async (data, variables) => {
        const address =
          typeof data.accounts[0] === "string"
            ? data.accounts[0]
            : (data.accounts[0] as { address?: string })?.address;

        if (address !== undefined && address !== "") {
          const connector = variables.connector;
          const wallet = typeof connector === "function" ? null : walletIdForConnector(connector);
          if (wallet !== null) onStatusChange?.({ kind: "linking", wallet });

          const outcome = await linkConnectedWallet(address, signMessageAsync);
          if (outcome === "unauthenticated") {
            requireSignIn(address);
            onStatusChange?.({ kind: "idle" });
          } else if (outcome === "failed") {
            reportLinkFailure();
          } else {
            onStatusChange?.({ kind: "idle" });
          }
          void refreshWalletStatus();
        }
      },
    },
  });

  const connect = (wallet: WalletId): void => {
    if (getWalletAvailability(wallet) === "missing") {
      onStatusChange?.({ kind: "missing", wallet });
      return;
    }
    const connector = connectors.find((candidate) => walletIdForConnector(candidate) === wallet);
    if (connector === undefined) {
      onStatusChange?.({ kind: "missing", wallet });
      return;
    }
    onStatusChange?.({ kind: "connecting", wallet });
    mutate({ connector });
  };

  return { connect, isPending };
}

export function useWalletLinkRetry(): void {
  const pendingAddress = usePendingWalletLink();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { mutateAsync: signMessageAsync } = useSignMessage();
  const attemptedRef = useRef<string | null>(null);

  useEffect(() => {
    if (pendingAddress === null) {
      attemptedRef.current = null;
      return () => {};
    }
    if (!isAuthenticated || attemptedRef.current === pendingAddress) return () => {};
    attemptedRef.current = pendingAddress;

    let cancelled = false;
    void (async () => {
      const outcome = await linkConnectedWallet(pendingAddress, signMessageAsync);
      if (cancelled) return;
      if (outcome === "unauthenticated") {
        useAuthStore.getState().setToken(null);
        useAuthStore.getState().setUser(null);
      } else if (outcome === "failed") {
        reportLinkFailure();
      }
      setPendingLinkAddress(null);
      await useAuthStore.getState().refreshWalletStatus();
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, pendingAddress, signMessageAsync]);
}
