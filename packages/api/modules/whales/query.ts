import { Effect, Schema } from "effect";
import {
  WHALE_POSITIONS_LIMIT_DEFAULT,
  WHALE_POSITIONS_LIMIT_MAX,
  WHALE_POSITIONS_LIMIT_MIN,
} from "@0xsignal/shared";
import {
  NormalizedEnum,
  PositiveIntegerFromQuery,
  TrimmedString,
  parseQuery,
} from "../../platform/http/utils/param-parsers";

const whaleSide = NormalizedEnum(["buy", "sell"]);

const whaleSort = NormalizedEnum(["notional", "pnl", "funding"]);

const positiveNumber = Schema.FiniteFromString.pipe(Schema.check(Schema.isGreaterThan(0)));

const COIN_SUMMARY_PER_SIDE_DEFAULT = 8;
const COIN_SUMMARY_PER_SIDE_MAX = 25;

const whalePositionsQuery = Schema.Struct({
  symbol: Schema.optionalKey(TrimmedString),
  side: Schema.optionalKey(whaleSide),
  pnlMin: Schema.optionalKey(Schema.FiniteFromString),
  pnlMax: Schema.optionalKey(Schema.FiniteFromString),
  fundingMin: Schema.optionalKey(Schema.FiniteFromString),
  sort: Schema.optionalKey(whaleSort),
  limit: Schema.optionalKey(PositiveIntegerFromQuery),
  cursor: Schema.optionalKey(TrimmedString),
});

const clampLimit = (limit: number | undefined): number =>
  Math.min(
    Math.max(limit ?? WHALE_POSITIONS_LIMIT_DEFAULT, WHALE_POSITIONS_LIMIT_MIN),
    WHALE_POSITIONS_LIMIT_MAX,
  );

export const parseWhalePositionsQuery = (searchParams: URLSearchParams) =>
  parseQuery(searchParams, whalePositionsQuery).pipe(
    Effect.map((query) =>
      Object.assign(query, {
        sort: query.sort ?? "notional",
        limit: clampLimit(query.limit),
      }),
    ),
  );

const whaleCoinSummaryQuery = Schema.Struct({
  coin: TrimmedString.pipe(
    Schema.annotateKey({ messageMissingKey: "Missing required query parameter: coin" }),
  ),
  markPx: Schema.optionalKey(positiveNumber),
  perSide: Schema.optionalKey(PositiveIntegerFromQuery),
  address: Schema.optionalKey(TrimmedString),
});

const clampPerSide = (perSide: number | undefined): number =>
  Math.min(Math.max(perSide ?? COIN_SUMMARY_PER_SIDE_DEFAULT, 1), COIN_SUMMARY_PER_SIDE_MAX);

export const parseWhaleCoinSummaryQuery = (searchParams: URLSearchParams) =>
  parseQuery(searchParams, whaleCoinSummaryQuery).pipe(
    Effect.map((query) => {
      const parsed: {
        coin: string;
        perSide: number;
        markPx?: number;
        address?: string;
      } = {
        coin: query.coin,
        perSide: clampPerSide(query.perSide),
      };
      if (query.markPx !== undefined) parsed.markPx = query.markPx;
      if (query.address !== undefined) parsed.address = query.address;
      return parsed;
    }),
  );
