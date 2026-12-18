interface Firing {
  ruleId: string;
  firedAt: string;
}

const lastFiredCache = new WeakMap<readonly Firing[], Map<string, string>>();

export function buildLastFiredByRule(deliveries: readonly Firing[]): Map<string, string> {
  const cached = lastFiredCache.get(deliveries);
  if (cached !== undefined) return cached;
  const lastFired = new Map<string, string>();
  for (const { ruleId, firedAt } of deliveries) {
    if (lastFired.has(ruleId)) continue;
    lastFired.set(ruleId, firedAt);
  }
  lastFiredCache.set(deliveries, lastFired);
  return lastFired;
}
