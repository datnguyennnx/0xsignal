/**
 * The order book's price-precision domain. Declared once here; every selector,
 * store and subscription guard imports it so the range cannot drift.
 */
export type Precision = 2 | 3 | 4 | 5;

export const MIN_SIG_FIGS = 2 as const;
const SIG_FIGS_CEILING = 5 as const;
export const MAX_SIG_FIGS = SIG_FIGS_CEILING;
export const DEFAULT_SIG_FIGS: Precision = SIG_FIGS_CEILING;

export const NULL_PLACEHOLDER = "—";

export const isSigFigs = (value: unknown): value is Precision =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= MIN_SIG_FIGS &&
  value <= MAX_SIG_FIGS;

/**
 * The order book's "Raw" selector renders at this fixed sig-fig count, not at
 * unbounded precision: every book surface substitutes it when no aggregation
 * is requested. Chart prices are pinned to it so the selector never restyles
 * the chart.
 */
export const RAW_PRICE_NSIG_FIGS = SIG_FIGS_CEILING;

const usdTwoDecimalsFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const compactUsdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 2,
});

const compactNumberFormatter = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const MAX_FORMATTER_CACHE_SIZE = 64;

const formatterCache = new Map<string, Intl.NumberFormat>();

// Constructing an Intl.NumberFormat costs microseconds; price and axis
// formatting run per row per render, and their option sets are bounded.
const formatterCacheKey = (locale: string, options: Intl.NumberFormatOptions): string =>
  `${locale}|${options.style ?? ""}|${options.currency ?? ""}|${options.notation ?? ""}|${options.minimumFractionDigits ?? ""}|${options.maximumFractionDigits ?? ""}`;

const getFormatter = (locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat => {
  const key = formatterCacheKey(locale, options);
  const cached = formatterCache.get(key);
  if (cached !== undefined) return cached;

  const formatter = new Intl.NumberFormat(locale, options);
  if (formatterCache.size >= MAX_FORMATTER_CACHE_SIZE) {
    const oldestKey = formatterCache.keys().next().value;
    if (oldestKey !== undefined) formatterCache.delete(oldestKey);
  }
  formatterCache.set(key, formatter);
  return formatter;
};

/** Re-exported so display-only consumers need a single formatting module. */
export { truncateAddress } from "./address";

export const formatPrice = (price: number, pxDecimals?: number): string => {
  const maxDec = pxDecimals ?? Math.min(MAX_SIG_FIGS, 6);
  const config =
    price >= 1000
      ? { min: Math.min(2, maxDec), max: Math.min(2, maxDec) }
      : price >= 1
        ? { min: Math.min(2, maxDec), max: Math.min(4, maxDec) }
        : { min: Math.min(4, maxDec), max: Math.min(6, maxDec) };

  return getFormatter("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: config.min,
    maximumFractionDigits: config.max,
  }).format(price);
};

export const formatSize = (size: number): string => {
  if (size >= 1_000_000) return `${(size / 1_000_000).toFixed(2)}M`;
  if (size >= 1_000) return `${(size / 1_000).toFixed(2)}K`;
  return size.toFixed(size < 1 ? 4 : 2);
};

export const formatOrderSize = (size: number | string, szDecimals: number): string => {
  const value = typeof size === "number" ? size : Number(size);
  if (!Number.isFinite(value)) return "";
  const factor = 10 ** szDecimals;
  const truncated = Math.floor(value * factor) / factor;
  const fixed = truncated.toFixed(szDecimals);
  if (!fixed.includes(".")) return fixed;
  return fixed.replace(/0+$/, "").replace(/\.$/, "");
};

/**
 * Format a price that has been rounded to N significant figures.
 * Determines the appropriate number of decimal places based on the
 * price magnitude and the nSigFigs value.
 */
export const formatPriceWithNSigFigs = (price: number, n: number): string => {
  if (!Number.isFinite(price)) return NULL_PLACEHOLDER;
  if (price <= 0 || n <= 0) {
    return getFormatter("en-US", { maximumFractionDigits: 6 }).format(price);
  }
  const decimals = Math.max(0, n - Math.floor(Math.log10(Math.abs(price))) - 1);
  return getFormatter("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(price);
};

const isFiniteNumber = (value: number | null | undefined): value is number =>
  value != null && Number.isFinite(value);

export const formatCompactUsd = (value: number | null | undefined): string => {
  if (!isFiniteNumber(value)) return NULL_PLACEHOLDER;
  if (Math.abs(value) < 10_000) {
    return usdTwoDecimalsFormatter.format(value);
  }
  return compactUsdFormatter.format(value);
};

/**
 * Calculate milliseconds remaining until the next funding interval (top of the hour).
 */
export const getNextFundingMs = (): number => {
  const now = new Date();
  const next = new Date(now);
  next.setMinutes(0, 0, 0);
  if (next.getTime() <= now.getTime()) {
    next.setHours(next.getHours() + 1);
  }
  return next.getTime() - now.getTime();
};

export const formatSignedPercent = (value: number | null | undefined): string => {
  if (!isFiniteNumber(value)) return NULL_PLACEHOLDER;
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
};

export const formatSignedUsd = (value: number | null | undefined): string => {
  if (!isFiniteNumber(value)) return NULL_PLACEHOLDER;
  return `${value >= 0 ? "+" : "-"}${formatCompactUsd(Math.abs(value))}`;
};

export const formatAxis = (value: number | null | undefined): string => {
  if (!isFiniteNumber(value)) return NULL_PLACEHOLDER;
  if (Math.abs(value) >= 10_000) {
    return compactNumberFormatter.format(value);
  }
  return getFormatter("en-US", { maximumFractionDigits: 2 }).format(value);
};

export const formatFundingPercent = (value: number | null | undefined): string => {
  if (!isFiniteNumber(value)) return NULL_PLACEHOLDER;
  const pct = value * 100;
  return `${pct >= 0 ? "+" : ""}${pct.toFixed(4)}%`;
};

export const formatMarketPrice = (value: number, decimals: number): string =>
  getFormatter("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);

export const formatMarketUsdFull = (value: number): string =>
  getFormatter("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);

export const formatSignedAbs = (value: number, decimals: number): string =>
  `${value >= 0 ? "+" : "-"}${formatMarketPrice(Math.abs(value), decimals)}`;

const tableTimeFormatter = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const clockTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const monthDayFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

export function formatTableTime(ts: number): string {
  if (!Number.isFinite(ts)) return NULL_PLACEHOLDER;
  const parts = tableTimeFormatter.formatToParts(new Date(ts));
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("month")}/${part("day")}/${part("year")} - ${part("hour")}:${part("minute")}:${part("second")}`;
}

export const formatClockTime = (ts: number): string =>
  Number.isFinite(ts) ? clockTimeFormatter.format(new Date(ts)) : NULL_PLACEHOLDER;

export const formatMonthDay = (ts: number): string =>
  Number.isFinite(ts) ? monthDayFormatter.format(new Date(ts)) : NULL_PLACEHOLDER;

export function formatOrderStatus(status: string): string {
  switch (status) {
    case "open":
      return "Open";
    case "filled":
      return "Filled";
    case "triggered":
      return "Triggered";
    default:
      if (status.toLowerCase().includes("cancel")) return "Canceled";
      return status.charAt(0).toUpperCase() + status.slice(1);
  }
}
