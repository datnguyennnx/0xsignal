import { memo, useMemo, type JSX } from "react";
import type { ChartDataPoint } from "@0xsignal/shared";

const TONE_LOSS = "var(--market-down)";
const TONE_GAIN = "var(--market-up)";
const TONE_FLAT = "var(--muted-foreground)";
const FLAT_PATH = "M 0 50 L 100 50";

interface CoinPriceSparklineProps {
  candles: readonly ChartDataPoint[];
  liveClose?: number | null;
}

interface CandleSeries {
  readonly prefix: readonly number[];
  readonly min: number | null;
  readonly max: number | null;
  readonly tail: number | null;
  readonly hasCandle: boolean;
}

interface SparklineGeometry {
  readonly linePath: string;
  readonly tone: string;
}

const FLAT_GEOMETRY: SparklineGeometry = { linePath: FLAT_PATH, tone: TONE_FLAT };

function summarizeCandles(candles: readonly ChartDataPoint[]): CandleSeries {
  const prefix: number[] = [];
  let min: number | null = null;
  let max: number | null = null;
  for (let index = 0; index < candles.length - 1; index += 1) {
    const close = candles[index]?.close;
    if (close === undefined || !Number.isFinite(close)) continue;
    prefix.push(close);
    if (min === null || close < min) min = close;
    if (max === null || close > max) max = close;
  }

  const lastCandle = candles.at(-1);
  const lastClose = lastCandle?.close;
  const tail = lastClose !== undefined && Number.isFinite(lastClose) ? lastClose : null;
  return { prefix, min, max, tail, hasCandle: lastCandle !== undefined };
}

function formatHead(
  closes: readonly number[],
  lastIndex: number,
  min: number,
  max: number,
): string {
  let path = "";
  for (let index = 0; index < lastIndex; index += 1) {
    const close = closes[index];
    if (close === undefined) continue;
    const x = (index / lastIndex) * 100;
    const y = 100 - ((close - min) / (max - min)) * 100;
    path += `${index === 0 ? "M" : " L"} ${x} ${y}`;
  }
  return path;
}

function resolveTail(series: CandleSeries, liveClose: number | null): number | null {
  const liveValid =
    series.hasCandle && liveClose !== null && Number.isFinite(liveClose) && liveClose > 0;
  return liveValid ? liveClose : series.tail;
}

function resolveMin(min: number | null, tail: number | null): number | null {
  if (tail === null) return min;
  return min === null ? tail : Math.min(min, tail);
}

function resolveMax(max: number | null, tail: number | null): number | null {
  if (tail === null) return max;
  return max === null ? tail : Math.max(max, tail);
}

function deriveGeometry(series: CandleSeries, liveClose: number | null): SparklineGeometry {
  const tail = resolveTail(series, liveClose);
  const min = resolveMin(series.min, tail);
  const max = resolveMax(series.max, tail);
  const count = series.prefix.length + (tail === null ? 0 : 1);
  if (min === null || max === null || count < 2 || max === min) return FLAT_GEOMETRY;

  const headLine = formatHead(series.prefix, count - 1, min, max);
  const last = tail ?? series.prefix.at(-1) ?? null;
  if (last === null) return FLAT_GEOMETRY;

  const lastY = 100 - ((last - min) / (max - min)) * 100;
  const first = series.prefix[0] ?? tail ?? last;
  return {
    linePath: `${headLine} L 100 ${lastY}`,
    tone: last < first ? TONE_LOSS : TONE_GAIN,
  };
}

function SparklineShape({ linePath, tone }: SparklineGeometry): JSX.Element {
  return (
    <svg
      className="h-full w-full"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d={`${linePath} L 100 100 L 0 100 Z`} fill={tone} fillOpacity={0.16} />
      <path
        d={linePath}
        fill="none"
        stroke={tone}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function CoinPriceSparkline({ candles, liveClose = null }: CoinPriceSparklineProps): JSX.Element {
  const series = useMemo(() => summarizeCandles(candles), [candles]);
  const geometry = useMemo(() => deriveGeometry(series, liveClose), [series, liveClose]);
  return <SparklineShape {...geometry} />;
}

export default memo(CoinPriceSparkline);
