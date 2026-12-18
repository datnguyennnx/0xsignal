import { useEffect, useMemo, useState } from "react";
import { evaluate, initialState, type Rule } from "@0xsignal/shared/alerts";

import { useCandleHistory } from "@/features/trade/hooks/use-candle-history";
import { parsePriceSubject } from "@/core/utils/instrument";
import { SENTENCE_PARSE_DEBOUNCE_MS } from "@/lib/timing";

const PREVIEW_INTERVAL = "1m";
const PREVIEW_CANDLE_LIMIT = 7 * 24 * 60;
const PREVIEW_CHUNK_SIZE = 2_000;

type PriceRule = Extract<Rule, { kind: "price" }>;
type PriceOp = PriceRule["condition"]["op"];
type PriceSubject = PriceRule["condition"]["subject"];

type PreviewCandles = readonly { readonly time: number; readonly close: number }[];

type PreviewResult = {
  readonly key: string;
  readonly candles: PreviewCandles;
  readonly count: number;
};

function previewKey(symbol: string, rule: PriceRule): string {
  return JSON.stringify([
    symbol,
    rule.condition.subject,
    rule.condition.op,
    rule.condition.value,
    rule.for_seconds,
    rule.cooldown_seconds,
    rule.once === true,
    rule.enabled,
    rule.expires_at ?? null,
  ]);
}

type DraftFields = {
  readonly subject: PriceSubject | null;
  readonly op: PriceOp | null;
  readonly threshold: number | null;
  readonly forSeconds: number;
  readonly cooldownSeconds: number;
  readonly once: boolean;
  readonly ruleEnabled: boolean;
  readonly expiresAt: string | null;
};

function draftFields(draft: Rule | null): DraftFields {
  const price = draft?.kind === "price" ? draft : null;
  return {
    subject: price?.condition.subject ?? null,
    op: price?.condition.op ?? null,
    threshold: price?.condition.value ?? null,
    forSeconds: draft?.for_seconds ?? 0,
    cooldownSeconds: draft?.cooldown_seconds ?? 0,
    once: draft?.once === true,
    ruleEnabled: draft?.enabled ?? true,
    expiresAt: draft?.expires_at ?? null,
  };
}

function usePreviewRule(draft: Rule | null): PriceRule | null {
  const { subject, op, threshold, forSeconds, cooldownSeconds, once, ruleEnabled, expiresAt } =
    draftFields(draft);

  return useMemo<PriceRule | null>(() => {
    if (subject === null || op === null || threshold === null) return null;
    return {
      v: 1,
      kind: "price",
      name: "",
      for_seconds: forSeconds,
      cooldown_seconds: cooldownSeconds,
      once,
      targets: ["inapp"],
      severity: "info",
      summary: "",
      enabled: ruleEnabled,
      expires_at: expiresAt,
      condition: { subject, op, value: threshold },
    };
  }, [subject, op, threshold, forSeconds, cooldownSeconds, once, ruleEnabled, expiresAt]);
}

function useSettledPreviewKey(active: boolean, key: string | null): string | null {
  const [settledKey, setSettledKey] = useState<string | null>(null);

  useEffect(() => {
    if (!active || key === null) {
      const handle = setTimeout(() => {
        setSettledKey((previous) => (previous === null ? previous : null));
      }, 0);
      return () => {
        clearTimeout(handle);
      };
    }
    const handle = setTimeout(() => {
      setSettledKey((previous) => (previous === key ? previous : key));
    }, SENTENCE_PARSE_DEBOUNCE_MS);
    return () => {
      clearTimeout(handle);
    };
  }, [active, key]);

  return settledKey;
}

function startReplay(
  priceRule: PriceRule | null,
  key: string | null,
  candles: PreviewCandles | undefined,
  onComplete: (result: PreviewResult) => void,
): (() => void) | undefined {
  if (priceRule === null || key === null || candles === undefined || candles.length === 0) {
    return undefined;
  }
  const last = candles.at(-1);
  if (last === undefined) return undefined;
  const now = last.time * 1000;
  let cancelled = false;
  let handle: ReturnType<typeof setTimeout> | null = null;
  let index = 0;
  let count = 0;
  let state = initialState();

  const step = () => {
    if (cancelled) return;
    const end = Math.min(index + PREVIEW_CHUNK_SIZE, candles.length);
    for (let cursor = index; cursor < end; cursor += 1) {
      const candle = candles[cursor];
      const time = candle.time * 1000;
      if (time > now) continue;
      const outcome = evaluate(priceRule, { kind: "price", value: candle.close }, time, state);
      state = outcome.state;
      if (outcome.fire !== null) count += 1;
    }
    index = end;
    if (index < candles.length) {
      handle = setTimeout(step, 0);
      return;
    }
    onComplete({ key, candles, count });
  };
  handle = setTimeout(step, 0);
  return () => {
    cancelled = true;
    if (handle !== null) clearTimeout(handle);
  };
}

function needsReplay(
  settled: boolean,
  isError: boolean,
  priceRule: PriceRule | null,
  key: string | null,
  data: PreviewCandles | undefined,
  result: PreviewResult | null,
): boolean {
  if (!settled || isError || priceRule === null || key === null) return false;
  if (result !== null && result.key === key && result.candles === data) return false;
  return data !== undefined && data.length > 0;
}

function useReplayResult(
  priceRule: PriceRule | null,
  key: string | null,
  settled: boolean,
  data: PreviewCandles | undefined,
  isError: boolean,
): PreviewResult | null {
  const [result, setResult] = useState<PreviewResult | null>(null);

  useEffect(() => {
    let stopReplay: (() => void) | undefined;
    if (needsReplay(settled, isError, priceRule, key, data, result)) {
      stopReplay = startReplay(priceRule, key, data, setResult);
    }
    return stopReplay;
  }, [settled, isError, priceRule, key, data, result]);

  return result;
}

type PreviewState = {
  readonly draft: Rule | null;
  readonly enabled: boolean;
  readonly priceRule: PriceRule | null;
  readonly key: string | null;
  readonly settled: boolean;
  readonly data: PreviewCandles | undefined;
  readonly isError: boolean;
  readonly isPending: boolean;
  readonly result: PreviewResult | null;
};

function resolvePreviewCount({
  draft,
  enabled,
  priceRule,
  key,
  settled,
  data,
  isError,
  isPending,
  result,
}: PreviewState): number | null | undefined {
  if (draft === null) return null;
  if (draft.kind !== "price") return undefined;
  if (!enabled || priceRule === null || key === null) return undefined;
  if (isError) return null;
  if (!settled) return undefined;
  if (data === undefined) return isPending ? undefined : null;
  if (data.length === 0) return null;
  if (result !== null && result.key === key && result.candles === data) return result.count;
  return undefined;
}

/**
 * Replays the draft over the last seven days of one-minute closes after the
 * draft settles. `undefined` means loading; `null` means no history to check.
 */
export function usePricePreview(draft: Rule | null, enabled: boolean): number | null | undefined {
  const priceRule = usePreviewRule(draft);
  const symbol = priceRule === null ? "" : (parsePriceSubject(priceRule.condition.subject) ?? "");
  const key = priceRule === null || symbol === "" ? null : previewKey(symbol, priceRule);
  const active = enabled && key !== null;
  const settledKey = useSettledPreviewKey(active, key);
  const settled = active && settledKey === key;
  const { data, isError, isPending } = useCandleHistory(
    symbol,
    PREVIEW_INTERVAL,
    PREVIEW_CANDLE_LIMIT,
    settled,
  );
  const result = useReplayResult(priceRule, key, settled, data, isError);

  return resolvePreviewCount({
    draft,
    enabled,
    priceRule,
    key,
    settled,
    data,
    isError,
    isPending,
    result,
  });
}
