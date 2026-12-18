/// <reference lib="es2023.array" />
import { AVAILABLE_INDICATORS, INDICATOR_REGISTRY_BY_ID } from "./constants";
import type { IndicatorConfig } from "./types";

export type {
  IndicatorConfig,
  ActiveIndicator,
  IndicatorCategory,
  IndicatorOutputType,
  IndicatorParamDefinition,
  IndicatorUsageInfo,
} from "./types";

export { AVAILABLE_INDICATORS };

const quantize = (value: number, step: number): number => {
  const decimals = step.toString().includes(".") ? step.toString().split(".")[1].length : 0;
  return Number((Math.round(value / step) * step).toFixed(decimals));
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const getIndicatorBaseId = (id: string): string => id.split("-")[0];

export const getIndicatorConfigById = (id: string): IndicatorConfig | undefined =>
  INDICATOR_REGISTRY_BY_ID.get(getIndicatorBaseId(id))?.catalog;

export const normalizeIndicatorParams = (
  config: IndicatorConfig,
  input?: Record<string, number>,
): Record<string, number> => {
  if (config.params.length === 0) {
    return { ...config.defaultParams };
  }

  const normalized: Record<string, number> = { ...config.defaultParams };
  for (const paramDef of config.params) {
    const fallback = config.defaultParams[paramDef.key] ?? paramDef.min;
    const rawValue = input?.[paramDef.key];
    const sourceValue =
      typeof rawValue === "number" && Number.isFinite(rawValue) ? rawValue : fallback;
    const clamped = clamp(sourceValue, paramDef.min, paramDef.max);
    const quantized =
      paramDef.control === "int" ? Math.round(clamped) : quantize(clamped, paramDef.step);
    normalized[paramDef.key] = quantized;
  }
  return normalized;
};

export const createIndicatorInstanceId = (
  config: IndicatorConfig,
  params: Record<string, number>,
): string => {
  if (!config.allowMultiple) {
    return config.id;
  }

  if (typeof params.period === "number") {
    return `${config.id}-${params.period}`;
  }

  const signature = Object.keys(params)
    .toSorted()
    .map((key) => `${key}${String(params[key]).replaceAll(".", "_")}`)
    .join("-");

  return signature.length > 0 ? `${config.id}-${signature}` : config.id;
};
