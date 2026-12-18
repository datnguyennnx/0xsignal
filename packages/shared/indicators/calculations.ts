/**
 * Indicator calculations - shared between frontend and backend
 * Pure functions using shared math utilities
 */

import type { ChartDataPoint } from "../types/chart";
import type { BandIndicatorDataPoint } from "./types";
import { calculateEMA } from "./calculators/trend";
import { calculateATR } from "./calculators/volatility";

export {
  calculateADX,
  calculateEMA,
  calculateHMA,
  calculateParabolicSAR,
  calculateSMA,
  calculateSuperTrend,
  calculateVWMA,
  calculateWMA,
} from "./calculators/trend";

export {
  calculateATR,
  calculateBollingerBands,
  calculateDonchianChannels,
} from "./calculators/volatility";

export function calculateKeltnerChannels(
  data: ChartDataPoint[],
  period: number = 20,
  multiplier: number = 2,
): BandIndicatorDataPoint[] {
  const middleSeries = calculateEMA(data, period);
  const atrSeries = calculateATR(data, period);
  const result: BandIndicatorDataPoint[] = [];
  const offset = data.length - atrSeries.length;
  for (let i = 0; i < atrSeries.length; i++) {
    const index = i + offset;
    if (index < 0 || index >= middleSeries.length) continue;
    const m = middleSeries[index];
    const atr = atrSeries[i].value;
    result.push({
      time: atrSeries[i].time,
      upper: m.value + multiplier * atr,
      middle: m.value,
      lower: m.value - multiplier * atr,
    });
  }
  return result;
}

export {
  calculateAwesomeOscillator,
  calculateCCI,
  calculateMACDLine,
  calculateMomentum,
  calculateROC,
  calculateRSI,
  calculateStochasticK,
  calculateTSI,
  calculateUltimateOscillator,
  calculateWilliamsR,
} from "./calculators/momentum";

export {
  calculateADLine,
  calculateCMF,
  calculateMFI,
  calculateNVI,
  calculateOBV,
  calculatePVT,
  calculateVWAP,
} from "./calculators/volume";

export {
  calculateRegressionSlope,
  calculateStandardDeviation,
  calculateZScore,
} from "./calculators/statistics";

export { calculateATRP, calculateChoppiness, calculateEfficiencyRatio } from "./calculators/regime";

export {
  calculateDVO,
  calculateKRI,
  calculateSTC,
  calculateVortexSpread,
  calculateVZO,
} from "./calculators/advanced";

export {
  calculateAroonOscillator,
  calculateChaikinOscillator,
  calculateEaseOfMovement,
  calculateHistoricalVolatility,
  calculatePPO,
  calculateStochRSI,
  calculateTRIX,
  calculateVolumeOscillator,
} from "./calculators/quant";
