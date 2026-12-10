interface Firing {
  ruleId: string;
  firedAt: string;
}

export function buildLastFiredByRule(deliveries: readonly Firing[]): Map<string, string> {
  const lastFired = new Map<string, string>();
  for (const { ruleId, firedAt } of deliveries) {
    if (lastFired.has(ruleId)) continue;
    lastFired.set(ruleId, firedAt);
  }
  return lastFired;
}
