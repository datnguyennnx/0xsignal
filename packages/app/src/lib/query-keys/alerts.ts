export const alertsKeys = {
  alerts: {
    all: ["alerts"] as const,
    list: () => [...alertsKeys.alerts.all, "list"] as const,
    deliveries: () => [...alertsKeys.alerts.all, "deliveries"] as const,
    channels: () => [...alertsKeys.alerts.all, "channels"] as const,
  },
} as const;

export const alertsNamespacePolicy = {
  alerts: { root: alertsKeys.alerts.all, privacy: "account", resyncOnWake: false },
} as const;
