export type WalletId = "metamask" | "coinbase";

export type ConnectStatus =
  | { kind: "idle" }
  | { kind: "connecting"; wallet: WalletId }
  | { kind: "linking"; wallet: WalletId }
  | { kind: "missing"; wallet: WalletId }
  | { kind: "error"; wallet: WalletId };

export const WALLET_LABELS: Record<WalletId, string> = {
  metamask: "MetaMask",
  coinbase: "Coinbase Wallet",
};

export const WALLET_INSTALL_URLS: Record<WalletId, string> = {
  metamask: "https://metamask.io/download/",
  coinbase: "https://www.coinbase.com/wallet/downloads",
};

type ProviderFlag = "isMetaMask" | "isCoinbaseWallet";

interface InjectedProvider {
  isMetaMask?: boolean;
  isCoinbaseWallet?: boolean;
  providers?: InjectedProvider[];
}

interface WalletWindow {
  ethereum?: InjectedProvider | undefined;
  coinbaseWalletExtension?: unknown;
}

function isInjectedProvider(value: unknown): value is InjectedProvider {
  return typeof value === "object" && value !== null;
}

function currentWalletWindow(): WalletWindow {
  if (typeof window === "undefined") return {};

  const walletWindow: WalletWindow = {
    coinbaseWalletExtension: Reflect.get(window, "coinbaseWalletExtension"),
  };
  const ethereum: unknown = Reflect.get(window, "ethereum");
  if (isInjectedProvider(ethereum)) walletWindow.ethereum = ethereum;
  return walletWindow;
}

function providerHasFlag(provider: InjectedProvider | undefined, flag: ProviderFlag): boolean {
  if (provider === undefined) return false;
  if (provider[flag] === true) return true;
  return (
    Array.isArray(provider.providers) &&
    provider.providers.some((entry) => isInjectedProvider(entry) && entry[flag] === true)
  );
}

export function getWalletAvailability(
  wallet: WalletId,
  win?: WalletWindow,
): "installed" | "missing" {
  const injected = win ?? currentWalletWindow();

  if (wallet === "coinbase") {
    if (injected.coinbaseWalletExtension !== undefined) return "installed";
    return providerHasFlag(injected.ethereum, "isCoinbaseWallet") ? "installed" : "missing";
  }

  return providerHasFlag(injected.ethereum, "isMetaMask") ? "installed" : "missing";
}

export function walletIdForConnector(connector: { id?: string; name?: string }): WalletId | null {
  const identity = `${connector.id ?? ""} ${connector.name ?? ""}`.toLowerCase();
  if (identity.includes("metamask")) return "metamask";
  if (identity.includes("coinbase")) return "coinbase";
  return null;
}
