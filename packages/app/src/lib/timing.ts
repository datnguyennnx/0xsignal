/**
 * The book stream settles on this cadence. A transition that lasts at least half
 * of it is still in flight when the next value lands, so the screen would show a
 * value that is not current. Rule: no transition when the source cadence is ≤ 2×
 * the transition duration; live values (depth bars, book numbers) update
 * instantly. `--dur-fast` is 120ms, so this cadence forbids a 120ms tween outright.
 */
export const BOOK_SETTLE_MS = 120;

/** @public */
export const RECONNECT_BASE_MS = 1_000;
/** @public */
export const RECONNECT_MAX_MS = 30_000;

const RECONNECT_JITTER_FLOOR = 0.5;

export function nextReconnectDelay(attempt: number): number {
  const nominal = Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * 2 ** Math.max(0, attempt));
  const spread = RECONNECT_JITTER_FLOOR + Math.random() * (1 - RECONNECT_JITTER_FLOOR);
  return Math.round(nominal * spread);
}

export const MARKET_STALE_MS = 65_000;

export const ALERT_DELIVERIES_POLL_MS = 60_000;
export const ALERT_CHANNELS_POLL_MS = 5_000;
export const ALERT_CHANNELS_STALE_MS = 15_000;
export const SENTENCE_PARSE_DEBOUNCE_MS = 250;

export const QUERY_STALE_MS = 30_000;
export const QUERY_GC_MS = 5 * 60_000;

export const CHART_INTERVAL_RESTORE_MS = 100;
export const CHART_LOAD_MORE_UNLOCK_MS = 1_500;

export const CANDLE_LOAD_MORE_COOLDOWN_MS = 1_000;
export const CANDLE_SPINNER_MIN_MS = 280;

export const LIGHT_FRAME_MS = 1_000 / 30;

export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** Mirrors `--dur-fast`; used when the token is missing or unreadable. */
export const DUR_FAST_FALLBACK_MS = 120;

/** Mirrors `--dur-slow`; used when the token is missing or unreadable. */
export const DUR_SLOW_FALLBACK_MS = 320;

export function parseDurationMs(raw: string, fallback: number): number {
  const token = raw.trim();
  if (token === "") return fallback;
  const milliseconds = token.endsWith("ms")
    ? Number(token.slice(0, -2))
    : Number(token.slice(0, -1)) * 1000;
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) return fallback;
  return Math.round(milliseconds);
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}
