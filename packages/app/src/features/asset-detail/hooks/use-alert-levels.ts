import { useMemo } from "react";

import { useAlerts } from "@/features/alerts/hooks/use-alerts";
import type { AlertPriceLevel } from "@/features/chart/lib/price-lines";
import { parsePriceSubject } from "@/core/utils/instrument";
import type { ApiRule } from "@/services/api/alerts";

export function selectAlertLevels(
  alerts: readonly ApiRule[] | undefined,
  symbol: string,
): AlertPriceLevel[] {
  const target = symbol.toUpperCase();
  const levels: AlertPriceLevel[] = [];
  const seenPrices = new Set<number>();

  for (const alert of alerts ?? []) {
    if (alert.kind !== "price" || !alert.enabled) continue;
    const subjectSymbol = parsePriceSubject(alert.condition.subject);
    if (subjectSymbol === null || subjectSymbol.toUpperCase() !== target) continue;
    const { value } = alert.condition;
    if (seenPrices.has(value)) continue;
    seenPrices.add(value);
    levels.push({ price: value, severity: alert.severity, label: alert.summary });
  }

  return levels;
}

interface AlertLevelsResult {
  readonly alertLevels: readonly AlertPriceLevel[];
  readonly alertCount: number;
  readonly ruleCount: number;
}

export function useAlertLevels(symbol: string): AlertLevelsResult {
  const { data: alerts } = useAlerts();

  return useMemo(() => {
    const alertLevels = selectAlertLevels(alerts, symbol);
    return { alertLevels, alertCount: alertLevels.length, ruleCount: alerts?.length ?? 0 };
  }, [alerts, symbol]);
}
