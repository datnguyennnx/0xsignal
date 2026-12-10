import { deriveMarkPrice } from "../utils/trade-math";

interface PositionDisplayInput {
  readonly szi: string;
  readonly entryPx: string;
  readonly positionValue: string;
  readonly unrealizedPnl: string;
  readonly returnOnEquity: string;
  readonly liquidationPx: string | null;
  readonly marginUsed: string;
}

type PositionSide = "long" | "short";

type LiquidationPolicy = "positive" | "non-zero";

type MarkPriceSource =
  | { readonly kind: "live"; readonly liveMid: number | null | undefined }
  | { readonly kind: "notional" }
  | { readonly kind: "none" };

interface PositionDisplayContext {
  readonly markPrice: MarkPriceSource;
  readonly liquidation: LiquidationPolicy;
}

export interface PositionDisplay {
  readonly side: PositionSide;
  readonly signedSize: number;
  readonly absoluteSize: number;
  readonly entryPrice: number;
  readonly notional: number;
  readonly netValue: number;
  readonly unrealizedPnl: number;
  readonly roePercent: number;
  readonly marginUsed: number;
  readonly liquidationPrice: number | null;
  readonly impliedMarkPrice: number;
  readonly markPrice: number | null;
}

function resolveLiquidationPrice(raw: string | null, policy: LiquidationPolicy): number | null {
  const price = Number(raw);
  const present = policy === "positive" ? price > 0 : raw !== null && price !== 0;
  return present ? price : null;
}

function resolveMarkPrice(
  positionValue: string,
  signedSize: number,
  impliedMarkPrice: number,
  source: MarkPriceSource,
): number | null {
  if (source.kind === "none") return null;
  if (source.kind === "notional") return deriveMarkPrice(positionValue, signedSize);
  return source.liveMid ?? impliedMarkPrice;
}

export function derivePositionDisplay(
  position: PositionDisplayInput,
  context: PositionDisplayContext,
): PositionDisplay {
  const signedSize = Number(position.szi);
  const entryPrice = Number(position.entryPx);
  const notional = Number(position.positionValue);
  const unrealizedPnl = Number(position.unrealizedPnl);
  const impliedMarkPrice = signedSize === 0 ? entryPrice : entryPrice + unrealizedPnl / signedSize;

  return {
    side: signedSize >= 0 ? "long" : "short",
    signedSize,
    absoluteSize: Math.abs(signedSize),
    entryPrice,
    notional,
    netValue: notional + unrealizedPnl,
    unrealizedPnl,
    roePercent: Number(position.returnOnEquity) * 100,
    marginUsed: Number(position.marginUsed),
    liquidationPrice: resolveLiquidationPrice(position.liquidationPx, context.liquidation),
    impliedMarkPrice,
    markPrice: resolveMarkPrice(
      position.positionValue,
      signedSize,
      impliedMarkPrice,
      context.markPrice,
    ),
  };
}
