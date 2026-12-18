import type { ChartDataPoint } from "../types/chart";
import {
  ADVANCED_INDICATORS,
  MOMENTUM_INDICATORS,
  QUANT_INDICATORS,
  REGIME_INDICATORS,
  STATISTICS_INDICATORS,
  TREND_INDICATORS,
  VOLATILITY_INDICATORS,
  VOLUME_INDICATORS,
} from "./catalog";
import type { BandIndicatorDataPoint, IndicatorConfig, IndicatorDataPoint } from "./types";
import {
  calculateADLine,
  calculateADX,
  calculateATR,
  calculateATRP,
  calculateAroonOscillator,
  calculateAwesomeOscillator,
  calculateBollingerBands,
  calculateCCI,
  calculateChaikinOscillator,
  calculateChoppiness,
  calculateCMF,
  calculateDonchianChannels,
  calculateDVO,
  calculateEaseOfMovement,
  calculateEfficiencyRatio,
  calculateEMA,
  calculateHistoricalVolatility,
  calculateHMA,
  calculateKeltnerChannels,
  calculateKRI,
  calculateMACDLine,
  calculateMFI,
  calculateMomentum,
  calculateNVI,
  calculateOBV,
  calculateParabolicSAR,
  calculatePPO,
  calculatePVT,
  calculateROC,
  calculateRegressionSlope,
  calculateRSI,
  calculateSMA,
  calculateStandardDeviation,
  calculateSTC,
  calculateStochRSI,
  calculateStochasticK,
  calculateSuperTrend,
  calculateTRIX,
  calculateTSI,
  calculateUltimateOscillator,
  calculateVolumeOscillator,
  calculateVortexSpread,
  calculateVWAP,
  calculateVWMA,
  calculateVZO,
  calculateWilliamsR,
  calculateWMA,
  calculateZScore,
} from "./calculations";

export const INDICATOR_OUTPUT = {
  BAND: "band" as const,
  HISTOGRAM: "histogram" as const,
  LINE: "line" as const,
} as const;

const INDICATOR_CATALOG = [
  ...TREND_INDICATORS,
  ...VOLATILITY_INDICATORS,
  ...MOMENTUM_INDICATORS,
  ...VOLUME_INDICATORS,
  ...STATISTICS_INDICATORS,
  ...REGIME_INDICATORS,
  ...ADVANCED_INDICATORS,
  ...QUANT_INDICATORS,
] as const satisfies readonly IndicatorConfig[];

export const AVAILABLE_INDICATORS: IndicatorConfig[] = [...INDICATOR_CATALOG];

type ScreamingSnake<
  S extends string,
  Prev extends string = "",
  Acc extends string = "",
> = S extends `${infer Head}${infer Tail}`
  ? Head extends Uppercase<Head>
    ? Head extends Lowercase<Head>
      ? ScreamingSnake<Tail, Head, `${Acc}${Head}`>
      : ScreamingSnake<
          Tail,
          Head,
          Prev extends ""
            ? `${Acc}${Head}`
            : Prev extends Lowercase<Prev>
              ? `${Acc}_${Head}`
              : `${Acc}${Head}`
        >
    : ScreamingSnake<Tail, Head, `${Acc}${Uppercase<Head>}`>
  : Acc;

const toIndicatorTypeKey = (id: string): string =>
  id
    .replaceAll(/[A-Z]/g, (letter: string, offset: number) =>
      offset > 0 && /[a-z]/.test(id[offset - 1] ?? "") ? `_${letter}` : letter,
    )
    .toUpperCase();

type IndicatorId = (typeof INDICATOR_CATALOG)[number]["id"];

export type IndicatorType = IndicatorId;

type IndicatorTypeMap = { readonly [Id in IndicatorId as ScreamingSnake<Id>]: Id };

const isIndicatorTypeMap = (
  value: Record<string, IndicatorId>,
): value is Record<string, IndicatorId> & IndicatorTypeMap =>
  Object.keys(value).length === INDICATOR_CATALOG.length &&
  INDICATOR_CATALOG.every((indicator) => value[toIndicatorTypeKey(indicator.id)] === indicator.id);

const buildIndicatorType = (): IndicatorTypeMap => {
  const entries: Record<string, IndicatorId> = {};
  for (const indicator of INDICATOR_CATALOG) {
    entries[toIndicatorTypeKey(indicator.id)] = indicator.id;
  }
  if (!isIndicatorTypeMap(entries)) {
    throw new Error("Indicator type map is incomplete");
  }
  return entries;
};

export const INDICATOR_TYPE: IndicatorTypeMap = buildIndicatorType();

export type BandIndicatorType = Extract<
  (typeof INDICATOR_CATALOG)[number],
  { readonly output: typeof INDICATOR_OUTPUT.BAND }
>["id"];

export type LineIndicatorType = Exclude<IndicatorType, BandIndicatorType>;

type LineCalculator = (
  data: ChartDataPoint[],
  params: Record<string, number>,
) => IndicatorDataPoint[] | null;

type BandCalculator = (
  data: ChartDataPoint[],
  params: Record<string, number>,
) => BandIndicatorDataPoint[] | null;

type LineOutput = typeof INDICATOR_OUTPUT.LINE | typeof INDICATOR_OUTPUT.HISTOGRAM;

interface LineIndicatorDefinition {
  readonly id: IndicatorType;
  readonly output: LineOutput;
  readonly catalog: IndicatorConfig;
  readonly calculate: LineCalculator;
}

interface BandIndicatorDefinition {
  readonly id: IndicatorType;
  readonly output: typeof INDICATOR_OUTPUT.BAND;
  readonly catalog: IndicatorConfig;
  readonly calculate: BandCalculator;
}

export type IndicatorDefinition = LineIndicatorDefinition | BandIndicatorDefinition;

const LINE_CALCULATORS: Record<LineIndicatorType, LineCalculator> = {
  [INDICATOR_TYPE.SMA]: (data, params) => calculateSMA(data, params.period),
  [INDICATOR_TYPE.EMA]: (data, params) => calculateEMA(data, params.period),
  [INDICATOR_TYPE.WMA]: (data, params) => calculateWMA(data, params.period),
  [INDICATOR_TYPE.HMA]: (data, params) => calculateHMA(data, params.period),
  [INDICATOR_TYPE.VWMA]: (data, params) => calculateVWMA(data, params.period),
  [INDICATOR_TYPE.VWAP]: (data) => calculateVWAP(data),
  [INDICATOR_TYPE.SUPER_TREND]: (data, params) =>
    calculateSuperTrend(data, params.period, params.multiplier),
  [INDICATOR_TYPE.PARABOLIC_SAR]: (data, params) =>
    calculateParabolicSAR(data, params.step, params.maxStep),
  [INDICATOR_TYPE.ADX]: (data, params) => calculateADX(data, params.period),
  [INDICATOR_TYPE.RSI]: (data, params) => calculateRSI(data, params.period),
  [INDICATOR_TYPE.MACD]: (data, params) =>
    calculateMACDLine(data, params.fast, params.slow, calculateEMA),
  [INDICATOR_TYPE.STOCHASTIC]: (data, params) => calculateStochasticK(data, params.period),
  [INDICATOR_TYPE.AO]: (data, params) => calculateAwesomeOscillator(data, params.fast, params.slow),
  [INDICATOR_TYPE.UO]: (data, params) =>
    calculateUltimateOscillator(data, params.short, params.medium, params.long),
  [INDICATOR_TYPE.WILLIAMS_R]: (data, params) => calculateWilliamsR(data, params.period),
  [INDICATOR_TYPE.CCI]: (data, params) => calculateCCI(data, params.period),
  [INDICATOR_TYPE.ROC]: (data, params) => calculateROC(data, params.period),
  [INDICATOR_TYPE.MOMENTUM]: (data, params) => calculateMomentum(data, params.period),
  [INDICATOR_TYPE.TSI]: (data, params) => calculateTSI(data, params.longPeriod, params.shortPeriod),
  [INDICATOR_TYPE.ZSCORE]: (data, params) => calculateZScore(data, params.period),
  [INDICATOR_TYPE.STDDEV]: (data, params) => calculateStandardDeviation(data, params.period),
  [INDICATOR_TYPE.LIN_REG_SLOPE]: (data, params) => calculateRegressionSlope(data, params.period),
  [INDICATOR_TYPE.ATRP]: (data, params) => calculateATRP(data, params.period),
  [INDICATOR_TYPE.CHOP]: (data, params) => calculateChoppiness(data, params.period),
  [INDICATOR_TYPE.EFFICIENCY_RATIO]: (data, params) =>
    calculateEfficiencyRatio(data, params.period),
  [INDICATOR_TYPE.STC]: (data, params) =>
    calculateSTC(data, params.fast, params.slow, params.cycle, params.smooth),
  [INDICATOR_TYPE.DVO]: (data, params) => calculateDVO(data, params.maPeriod, params.rankPeriod),
  [INDICATOR_TYPE.KRI]: (data, params) => calculateKRI(data, params.period),
  [INDICATOR_TYPE.VZO]: (data, params) => calculateVZO(data, params.period),
  [INDICATOR_TYPE.VORTEX]: (data, params) => calculateVortexSpread(data, params.period),
  [INDICATOR_TYPE.PPO]: (data, params) => calculatePPO(data, params.fast, params.slow),
  [INDICATOR_TYPE.TRIX]: (data, params) => calculateTRIX(data, params.period),
  [INDICATOR_TYPE.STOCH_RSI]: (data, params) =>
    calculateStochRSI(data, params.rsiPeriod, params.stochPeriod, params.smoothK),
  [INDICATOR_TYPE.VOLUME_OSC]: (data, params) =>
    calculateVolumeOscillator(data, params.short, params.long),
  [INDICATOR_TYPE.CHAIKIN_OSC]: (data, params) =>
    calculateChaikinOscillator(data, params.fast, params.slow),
  [INDICATOR_TYPE.EOM]: (data, params) => calculateEaseOfMovement(data, params.period),
  [INDICATOR_TYPE.HIST_VOL]: (data, params) =>
    calculateHistoricalVolatility(data, params.period, params.annualization),
  [INDICATOR_TYPE.AROON_OSC]: (data, params) => calculateAroonOscillator(data, params.period),
  [INDICATOR_TYPE.ATR]: (data, params) => calculateATR(data, params.period),
  [INDICATOR_TYPE.OBV]: (data) => calculateOBV(data),
  [INDICATOR_TYPE.MFI]: (data, params) => calculateMFI(data, params.period),
  [INDICATOR_TYPE.PVT]: (data) => calculatePVT(data),
  [INDICATOR_TYPE.NVI]: (data) => calculateNVI(data),
  [INDICATOR_TYPE.CMF]: (data, params) => calculateCMF(data, params.period),
  [INDICATOR_TYPE.AD_LINE]: (data) => calculateADLine(data),
};

const BAND_CALCULATORS: Record<BandIndicatorType, BandCalculator> = {
  [INDICATOR_TYPE.BOLLINGER_BANDS]: (data, params) =>
    calculateBollingerBands(data, params.period, params.stdDev),
  [INDICATOR_TYPE.KELTNER_CHANNELS]: (data, params) =>
    calculateKeltnerChannels(data, params.period, params.multiplier),
  [INDICATOR_TYPE.DONCHIAN_CHANNELS]: (data, params) =>
    calculateDonchianChannels(data, params.period),
};

const isCompleteRegistry = (
  registry: object,
): registry is Record<IndicatorType, IndicatorDefinition> =>
  Object.values(INDICATOR_TYPE).every((id) => Object.hasOwn(registry, id));

const isBandIndicatorType = (id: IndicatorType): id is BandIndicatorType =>
  Object.hasOwn(BAND_CALCULATORS, id);

const isLineIndicatorType = (id: IndicatorType): id is LineIndicatorType =>
  Object.hasOwn(LINE_CALCULATORS, id);

const buildDefinition = (catalog: (typeof INDICATOR_CATALOG)[number]): IndicatorDefinition => {
  const id: IndicatorType = catalog.id;
  const output = catalog.output;
  if (output === INDICATOR_OUTPUT.BAND) {
    if (!isBandIndicatorType(id)) {
      throw new Error(`Indicator "${id}" has band output but no band calculator`);
    }
    const calculate = BAND_CALCULATORS[id];
    if (calculate === undefined) {
      throw new Error(`Indicator "${id}" has band output but no band calculator`);
    }
    return { id, output, catalog, calculate };
  }
  if (!isLineIndicatorType(id)) {
    throw new Error(`Indicator "${id}" has no line calculator`);
  }
  const calculate = LINE_CALCULATORS[id];
  if (calculate === undefined) {
    throw new Error(`Indicator "${id}" has no line calculator`);
  }
  return { id, output, catalog, calculate };
};

const buildRegistry = (): Record<IndicatorType, IndicatorDefinition> => {
  const entries: [IndicatorType, IndicatorDefinition][] = [];
  const seen = new Set<IndicatorType>();
  for (const catalog of INDICATOR_CATALOG) {
    const id: IndicatorType = catalog.id;
    if (seen.has(id)) {
      throw new Error(`Duplicate indicator id "${id}" in catalog`);
    }
    seen.add(id);
    entries.push([id, buildDefinition(catalog)]);
  }
  const registry = Object.fromEntries(entries);
  if (!isCompleteRegistry(registry)) {
    throw new Error("Indicator registry is missing entries");
  }
  return registry;
};

export const INDICATOR_REGISTRY: Record<IndicatorType, IndicatorDefinition> = buildRegistry();

export const INDICATOR_REGISTRY_BY_ID: ReadonlyMap<string, IndicatorDefinition> = new Map(
  Object.entries(INDICATOR_REGISTRY),
);
