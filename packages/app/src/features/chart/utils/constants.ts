import { remToPx } from "@/core/utils/rem";

export const ALL_INTERVALS = [
  { value: "1m", label: "1m" },
  { value: "5m", label: "5m" },
  { value: "15m", label: "15m" },
  { value: "30m", label: "30m" },
  { value: "1h", label: "1h" },
  { value: "2h", label: "2h" },
  { value: "4h", label: "4h" },
  { value: "8h", label: "8h" },
  { value: "12h", label: "12h" },
  { value: "1d", label: "1D" },
  { value: "1w", label: "1W" },
] as const;

/** The widest pinned header interval is the page's opening interval. */
export const DEFAULT_INTERVAL = "1h" as const;

/** The pinned header intervals; the rest fall into the overflow menu. Derived from ALL_INTERVALS so the two cannot drift. */
const DEFAULT_INTERVAL_VALUES: ReadonlySet<string> = new Set(["1m", "5m", "15m", DEFAULT_INTERVAL]);

export const DEFAULT_INTERVALS = ALL_INTERVALS.filter((interval) =>
  DEFAULT_INTERVAL_VALUES.has(interval.value),
);

/** The mobile chart chips; the rest sit behind More. */
const MOBILE_PRESET_INTERVAL_VALUES: ReadonlySet<string> = new Set([
  "15m",
  DEFAULT_INTERVAL,
  "4h",
  "1d",
]);

export const MOBILE_PRESET_INTERVALS = ALL_INTERVALS.filter((interval) =>
  MOBILE_PRESET_INTERVAL_VALUES.has(interval.value),
);

export const MOBILE_MORE_INTERVALS = ALL_INTERVALS.filter(
  (interval) => !MOBILE_PRESET_INTERVAL_VALUES.has(interval.value),
);

export const isMobilePresetInterval = (interval: string): boolean =>
  MOBILE_PRESET_INTERVAL_VALUES.has(interval);

export const getVolumePaneHeight = (): number => remToPx(6.25);
