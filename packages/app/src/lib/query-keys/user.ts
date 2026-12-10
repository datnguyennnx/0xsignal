export const userKeys = {
  user: {
    all: ["user"] as const,
    agentRegistrations: (address: string) =>
      [...userKeys.user.all, "agentRegistrations", address] as const,
    clearinghouseState: (address: string) =>
      [...userKeys.user.all, "clearinghouseState", address] as const,
    spotClearinghouseState: (address: string) =>
      [...userKeys.user.all, "spotClearinghouseState", address] as const,
    openOrders: (address: string) => [...userKeys.user.all, "openOrders", address] as const,
    historicalOrders: (address: string) =>
      [...userKeys.user.all, "historicalOrders", address] as const,
    fills: (address: string) => [...userKeys.user.all, "fills", address] as const,
    portfolio: (address: string) => [...userKeys.user.all, "portfolio", address] as const,
    vaultEquities: (address: string) => [...userKeys.user.all, "vaultEquities", address] as const,
    userFunding: (address: string, startTime?: number, endTime?: number) =>
      [...userKeys.user.all, "userFunding", address, startTime, endTime] as const,
  },
} as const;

export const userNamespacePolicy = {
  user: { root: userKeys.user.all, privacy: "account", resyncOnWake: true },
} as const;
