import { listWallets } from "@/services/api/credentials";

export interface WalletStatus {
  hasLinkedWallet: boolean;
  hasUnverifiedWallet: boolean;
}

export const CLEARED_WALLET_STATUS: WalletStatus = {
  hasLinkedWallet: false,
  hasUnverifiedWallet: false,
};

type Wallet = Awaited<ReturnType<typeof listWallets>>[number];

export function walletStatusFromWallets(wallets: readonly Wallet[]): WalletStatus {
  return {
    hasLinkedWallet: wallets.length > 0,
    hasUnverifiedWallet: wallets.some((wallet) => !wallet.verified),
  };
}

export async function fetchWalletStatus(
  loadWallets: () => Promise<readonly Wallet[]> = listWallets,
): Promise<WalletStatus> {
  try {
    return walletStatusFromWallets(await loadWallets());
  } catch {
    return CLEARED_WALLET_STATUS;
  }
}
