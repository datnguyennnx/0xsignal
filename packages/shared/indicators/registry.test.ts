/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { AVAILABLE_INDICATORS, getIndicatorConfigById } from "./config";
import { INDICATOR_REGISTRY, INDICATOR_REGISTRY_BY_ID, INDICATOR_TYPE } from "./constants";
import { calculateBandIndicator, calculateLineIndicator } from "./dispatcher";
import {
  BAND_INDICATOR_IDS,
  HISTOGRAM_INDICATOR_IDS,
  isBandIndicator,
  isHistogramIndicator,
} from "./metadata";
import type { ActiveIndicator } from "./types";

describe("indicator registry", () => {
  test("every catalog entry is unique and resolves through the registry", () => {
    const ids = AVAILABLE_INDICATORS.map((indicator) => indicator.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Object.keys(INDICATOR_REGISTRY)).toHaveLength(ids.length);

    for (const indicator of AVAILABLE_INDICATORS) {
      const definition = INDICATOR_REGISTRY_BY_ID.get(indicator.id);
      expect(definition?.catalog).toBe(indicator);
      expect(definition?.output).toBe(indicator.output);
    }
  });

  test("INDICATOR_TYPE is derived from catalog ids", () => {
    const catalogIds = AVAILABLE_INDICATORS.map((indicator) => String(indicator.id)).sort();
    expect(Object.values(INDICATOR_TYPE).map(String).sort()).toEqual(catalogIds);
    expect(INDICATOR_TYPE.SMA).toBe("sma");
    expect(INDICATOR_TYPE.PARABOLIC_SAR).toBe("parabolicSAR");
    expect(INDICATOR_TYPE.BOLLINGER_BANDS).toBe("bollingerBands");
  });

  test("band and histogram classification follows catalog output", () => {
    const bandIds = AVAILABLE_INDICATORS.filter((indicator) => indicator.output === "band").map(
      (indicator) => indicator.id,
    );
    const histogramIds = AVAILABLE_INDICATORS.filter(
      (indicator) => indicator.output === "histogram",
    ).map((indicator) => indicator.id);

    expect(BAND_INDICATOR_IDS).toEqual(bandIds);
    expect(HISTOGRAM_INDICATOR_IDS).toEqual(histogramIds);

    for (const indicator of AVAILABLE_INDICATORS) {
      expect(isBandIndicator(indicator.id)).toBe(indicator.output === "band");
      expect(isHistogramIndicator(indicator.id)).toBe(indicator.output === "histogram");
    }

    expect(isBandIndicator("bollingerBands-20")).toBe(true);
    expect(isBandIndicator("sma-20")).toBe(false);
  });

  test("getIndicatorConfigById resolves parameterized instance ids to their base config", () => {
    expect(getIndicatorConfigById("sma-20")).toBe(getIndicatorConfigById("sma"));
    expect(getIndicatorConfigById("unknown")).toBeUndefined();
  });

  test("dispatchers reject indicators of the other output shape", () => {
    const data = [
      { time: 1, open: 1, high: 2, low: 1, close: 2, volume: 1 },
      { time: 2, open: 2, high: 3, low: 2, close: 3, volume: 1 },
    ];

    const active = (id: string): ActiveIndicator => {
      const config = getIndicatorConfigById(id);
      if (config === undefined) throw new Error(`Unknown indicator ${id}`);
      return { instanceId: id, config, params: config.defaultParams, visible: true };
    };

    expect(calculateLineIndicator(active("bollingerBands"), data)).toBeNull();
    expect(calculateBandIndicator(active("sma"), data)).toBeNull();
  });
});
