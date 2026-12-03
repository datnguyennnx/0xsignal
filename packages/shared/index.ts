/**
 * @0xsignal/shared — Shared type-and-utility library with no runtime dependencies.
 *
 * This package is the shared contract surface between frontend and backend.
 * All types in `schemas/` are pure TypeScript mirrors of Effect Schema definitions
 * in the owning backend packages.
 */

// Chart types
export type { ChartDataPoint } from "./types/chart";

// Market symbol normalization
export {
  parseSymbol,
  normalizeSymbol,
  type AssetKind,
  type NormalizedAsset,
} from "./utils/market-symbol";

// Candle normalizer
export { normalizeCandle } from "./utils/normalizeCandle";

// Indicator types
export type {
  IndicatorCategory,
  IndicatorOutputType,
  IndicatorParamControl,
  IndicatorParamDefinition,
  IndicatorUsageInfo,
  IndicatorConfig,
  ActiveIndicator,
  IndicatorDataPoint,
  BandIndicatorDataPoint,
} from "./indicators/types";

// Indicator config utilities
export {
  AVAILABLE_INDICATORS,
  getIndicatorBaseId,
  getIndicatorConfigById,
  normalizeIndicatorParams,
  createIndicatorInstanceId,
} from "./indicators/config";

// Indicator dispatcher
export {
  calculateLineIndicator,
  calculateBandIndicator,
  isBandIndicator,
  isHistogramIndicator,
} from "./indicators/dispatcher";

// Indicator metadata
export { BAND_INDICATOR_IDS, HISTOGRAM_INDICATOR_IDS } from "./indicators/metadata";

// API Boundary Schemas
export type { ApiErrorBody, ApiErrorCode } from "./schemas/errors";
export { API_ERROR_CODES, isApiErrorCode } from "./schemas/errors";
export type {
  Candle,
  MarketTicker,
  OrderBook,
  OrderBookLevel,
  MarketTypeCategory,
  EvmContractDescriptor,
  AggregatedMarket,
  CoverageWindow,
  CoverageResult,
  CandleResponse,
  RecentCandleResponse,
  HealthStatus,
  WsMarketChannel,
  WsMarketInterval,
  WsMarketSubscription,
} from "./schemas/market-data";
export { WS_MARKET_INTERVALS } from "./schemas/market-data";
export type {
  ClearinghouseState,
  SpotClearinghouseState,
  OpenOrder,
  FrontendOpenOrder,
  HistoricalOrderEntry,
  UserFill,
  PortfolioPeriod,
  PortfolioPeriodKey,
  PortfolioResponse,
  UserVaultEquity,
  UserFundingDelta,
  UserFundingEntry,
} from "./schemas/user-data";
export type {
  OrderSide,
  OrderType,
  TimeInForce,
  PlaceOrderEntry,
  PlaceOrderRequest,
  UpdateLeverageRequest,
  CancelEntry,
  CancelOrdersRequest,
  OrderIntentOrderType,
  OrderIntentStatus,
  OrderIntentRequest,
  OrderIntentValidation,
  OrderIntentResponse,
  OrderIntentResultRequest,
  OrderIntentResultResponse,
} from "./schemas/exchange";
export type { AuthMeResponse } from "./schemas/auth";
export type {
  CalendarImpact,
  CalendarCategory,
  CalendarSource,
  EconomicEvent,
  CalendarQuery,
  CalendarApiResponse,
} from "./schemas/economic-event";
export type {
  WhaleSide,
  WhaleTrade,
  WhalePositionSort,
  WhalePosition,
  WhalePositionsQuery,
  WhalePositionsApiResponse,
  WhaleLeaderboardRow,
  WhaleLiquidationSide,
  WhaleLiquidationRow,
  WhaleSubjectRank,
  WhaleCoinSummary,
} from "./schemas/whale";
export {
  WHALE_POSITIONS_LIMIT_DEFAULT,
  WHALE_POSITIONS_LIMIT_MIN,
  WHALE_POSITIONS_LIMIT_MAX,
} from "./schemas/whale";
