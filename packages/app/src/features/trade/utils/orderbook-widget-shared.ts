import type { CSSProperties } from "react";
import { normalizeSymbol } from "@0xsignal/shared";
import { RAW_PRICE_NSIG_FIGS } from "@/core/utils/formatters";

const sameSymbol = (left: string, right: string): boolean =>
  normalizeSymbol(left).toUpperCase() === normalizeSymbol(right).toUpperCase();

interface ScalingOptionLike {
  value: number;
}

export interface PriceScalingState {
  symbol: string;
  value: number;
}

interface BookSides {
  readonly bids: readonly unknown[];
  readonly asks: readonly unknown[];
}

export function hasRenderableBook(book: BookSides | undefined): boolean {
  return book !== undefined && (book.bids.length > 0 || book.asks.length > 0);
}

export function shouldApplyInitialPrecisionSync({
  symbol,
  userPriceScaling,
  hasSyncedForSymbol,
  userInteracted,
}: {
  symbol: string;
  userPriceScaling: PriceScalingState | null;
  hasSyncedForSymbol: boolean;
  userInteracted: boolean;
}): boolean {
  if (hasSyncedForSymbol || userInteracted) {
    return false;
  }

  return userPriceScaling === null || !sameSymbol(userPriceScaling.symbol, symbol);
}

function getEffectivePriceScaling(
  userPriceScaling: PriceScalingState | null,
  symbol: string,
  scalingOptions: ScalingOptionLike[],
): number {
  if (userPriceScaling !== null && sameSymbol(userPriceScaling.symbol, symbol)) {
    return userPriceScaling.value;
  }
  return scalingOptions.length > 0 ? scalingOptions[0].value : 0;
}

/**
 * Resolve the effective nSigFigs from the user's selection or the default option.
 * The `value` field of TickSizeOption now stores the nSigFigs value (2-5, or 0 for raw).
 */
export function getEffectiveNSigFigs(
  userPriceScaling: PriceScalingState | null,
  symbol: string,
  scalingOptions: ScalingOptionLike[],
): number | null {
  const raw = getEffectivePriceScaling(userPriceScaling, symbol, scalingOptions);
  if (raw === 0) return null; // Raw / no aggregation
  return raw;
}

/** Rows, spread strip and hover popup all render "Raw" at this precision. */
export function resolveBookDisplayNSigFigs(effectiveNSigFigs: number | null): number {
  return effectiveNSigFigs ?? RAW_PRICE_NSIG_FIGS;
}

// Module-level depth style cache to avoid object allocation per row per tick
const depthStyleCache = new Map<string, CSSProperties>();

/**
 * Depth is a live value, so the bar carries no transition: its width must equal
 * the current depth on every render. Motion belongs to static UI only (see the
 * cadence rule on `BOOK_SETTLE_MS` in `@/lib/timing`).
 */
export function getDepthStyle(percent: number, side: "bid" | "ask"): CSSProperties {
  const key = `${percent.toFixed(1)}-${side}`;
  let style = depthStyleCache.get(key);
  if (!style) {
    style = {
      width: "100%",
      transform: `scaleX(${Math.min(percent, 100) / 100})`,
      transformOrigin: "right center",
      transition: "none",
    };
    // Evict oldest entry if cache grows large (prevents memory leak over hours)
    if (depthStyleCache.size > 200) {
      const firstKey = depthStyleCache.keys().next().value;
      if (firstKey !== undefined) depthStyleCache.delete(firstKey);
    }
    depthStyleCache.set(key, style);
  }
  return style;
}
