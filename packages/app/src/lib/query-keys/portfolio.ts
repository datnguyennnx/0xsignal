export const portfolioKeys = {
  asset: {
    all: ["asset"] as const,
    price: (symbol: string) => [...portfolioKeys.asset.all, "price", symbol] as const,
    annotation: (coin: string) => [...portfolioKeys.asset.all, "annotation", coin] as const,
    logo: (symbol: string) => [...portfolioKeys.asset.all, "logo", symbol.toUpperCase()] as const,
    /** Predicted-funding epoch shared by every countdown for the same coin. */
    nextFunding: (coin: string) => [...portfolioKeys.asset.all, "next-funding", coin] as const,
  },
} as const;

export const portfolioNamespacePolicy = {
  asset: { root: portfolioKeys.asset.all, privacy: "public", resyncOnWake: false },
} as const;
