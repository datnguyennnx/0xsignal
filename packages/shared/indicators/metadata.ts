import { getIndicatorBaseId } from "./config";
import { INDICATOR_OUTPUT, INDICATOR_REGISTRY, INDICATOR_REGISTRY_BY_ID } from "./constants";
import type { IndicatorOutputType } from "./types";

const definitions = Object.values(INDICATOR_REGISTRY);

const idsWithOutput = (output: IndicatorOutputType): string[] =>
  definitions
    .filter((definition) => definition.output === output)
    .map((definition) => definition.id);

export const BAND_INDICATOR_IDS: string[] = idsWithOutput(INDICATOR_OUTPUT.BAND);
export const HISTOGRAM_INDICATOR_IDS: string[] = idsWithOutput(INDICATOR_OUTPUT.HISTOGRAM);

const hasOutput = (indicatorId: string, output: IndicatorOutputType): boolean =>
  INDICATOR_REGISTRY_BY_ID.get(getIndicatorBaseId(indicatorId))?.output === output;

export const isBandIndicator = (indicatorId: string): boolean =>
  hasOutput(indicatorId, INDICATOR_OUTPUT.BAND);

export const isHistogramIndicator = (indicatorId: string): boolean =>
  hasOutput(indicatorId, INDICATOR_OUTPUT.HISTOGRAM);
