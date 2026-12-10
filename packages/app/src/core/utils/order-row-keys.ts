import type { HistoricalOrderEntry } from "@0xsignal/shared";

import { isRecord } from "./identity";

function stablePayload(value: unknown): string {
  if (value === undefined) return "undefined";
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "undefined";
  if (Array.isArray(value)) return `[${value.map((entry) => stablePayload(entry)).join(",")}]`;
  if (!isRecord(value)) return "undefined";

  const fields = Object.keys(value)
    .toSorted()
    .map((key) => `${JSON.stringify(key)}:${stablePayload(value[key])}`);
  return `{${fields.join(",")}}`;
}

/**
 * React keys for historical orders. The same `oid|status|statusTimestamp`
 * repeats when the API returns one order more than once; identical payloads
 * share a key, while a genuinely different payload gets a stable `#2` suffix.
 */
export function assignOrderRowKeys(orders: readonly HistoricalOrderEntry[]): string[] {
  const payloadsByBase = new Map<string, string[]>();

  return orders.map((entry) => {
    const base = `${entry.order.oid}-${entry.status}-${entry.statusTimestamp}`;
    const payload = stablePayload(entry);

    let payloads = payloadsByBase.get(base);
    if (payloads === undefined) {
      payloads = [];
      payloadsByBase.set(base, payloads);
    }

    const index = payloads.indexOf(payload);
    if (index !== -1) return index === 0 ? base : `${base}#${index + 1}`;

    payloads.push(payload);
    return payloads.length === 1 ? base : `${base}#${payloads.length}`;
  });
}
