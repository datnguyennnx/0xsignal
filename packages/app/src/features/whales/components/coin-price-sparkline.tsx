import { memo, useMemo, type JSX } from "react";
import type { ChartDataPoint } from "@0xsignal/shared";

const TONE_LOSS = "var(--market-down)";
const TONE_GAIN = "var(--market-up)";
const TONE_FLAT = "var(--muted-foreground)";
const FLAT_CENTER_Y = 50;

interface CoinPriceSparklineProps {
  candles: readonly ChartDataPoint[];
}

type Point = readonly [x: number, y: number];

const FLAT_POINTS: Point[] = [
  [0, FLAT_CENTER_Y],
  [100, FLAT_CENTER_Y],
];

function finiteCloses(candles: readonly ChartDataPoint[]): number[] {
  const closes: number[] = [];
  for (const candle of candles) {
    if (Number.isFinite(candle.close)) closes.push(candle.close);
  }
  return closes;
}

function toPoints(closes: readonly number[]): Point[] | null {
  if (closes.length < 2) return null;
  let min = closes[0];
  let max = min;
  for (const close of closes) {
    if (close < min) min = close;
    if (close > max) max = close;
  }
  if (max === min) return null;
  return closes.map((close, index): Point => [
    (index / (closes.length - 1)) * 100,
    100 - ((close - min) / (max - min)) * 100,
  ]);
}

function toPath(points: readonly Point[]): string {
  return `M ${points.map(([x, y]) => `${x} ${y}`).join(" L ")}`;
}

interface SparklineShape {
  readonly path: string;
  readonly tone: string;
}

function buildShape(candles: readonly ChartDataPoint[]): SparklineShape {
  const closes = finiteCloses(candles);
  const points = toPoints(closes);
  if (points === null) return { path: toPath(FLAT_POINTS), tone: TONE_FLAT };
  const first = closes[0];
  const last = closes.at(-1) ?? first;
  return {
    path: toPath(points),
    tone: last < first ? TONE_LOSS : TONE_GAIN,
  };
}

function CoinPriceSparkline({ candles }: CoinPriceSparklineProps): JSX.Element {
  const { path: linePath, tone } = useMemo(() => buildShape(candles), [candles]);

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

export default memo(CoinPriceSparkline);
