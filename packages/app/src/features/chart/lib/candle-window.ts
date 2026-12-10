import type { ChartDataPoint } from "@0xsignal/shared";

export function candleWindowKey(candles: readonly ChartDataPoint[]): string {
  const first = candles[0];
  const last = candles.at(-1);
  return first === undefined || last === undefined
    ? "0"
    : `${candles.length}:${first.time}:${last.time}`;
}

export function candleWindowTimes(candles: readonly ChartDataPoint[]): ReadonlySet<number> {
  return new Set(candles.map((candle) => candle.time));
}
