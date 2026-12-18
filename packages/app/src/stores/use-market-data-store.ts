import { useEffect } from "react";
import { create } from "zustand";
import { subscribeWithSelector } from "zustand/middleware";
import {
  MAX_TRADE_TICKS,
  type AssetCtxSnapshot,
  type MarketStreamFactory,
  type MarketStreamPort,
  type TradeTick,
} from "@/core/market-stream-port";
import { isPageHidden, onPageVisibilityChange } from "@/lib/page-visibility";
import {
  MAX_BOOK_DEPTH,
  decodeCandleKey,
  processRawL2Levels,
  replaceBookLevels,
  type DisplayOrderbookLevel,
  type OrderbookData,
  type L2BookLevel,
} from "@/core/utils/hyperliquid";
import type { ChartDataPoint } from "@0xsignal/shared";
import {
  MAX_BUFFERED_CANDLES,
  mergeSortedBars,
  writeCandleKey,
} from "./use-market-data-store-helpers";

// ── Constants ──────────────────────────────────────────────────────

/** Active candle key + the previously viewed ones (bounded LRU). */
const MAX_CANDLE_KEYS = 4;
/** Bounded orderbook state per symbol (active + recently viewed). */
const MAX_ORDERBOOK_SYMBOLS = 6;

/** A level is removed when its parsed size is zero, never by string equality. */
const isZeroLevelSize = (size: string): boolean => Number(size) <= 0;

// ── Store interface ──────────────────────────────────────────────────

interface OrderbookMeta {
  readonly time: number | null;
  readonly degraded: readonly ("fast" | "slow")[];
}

export interface OrderbookSnapshotMeta {
  readonly time?: number | undefined;
  readonly degraded?: readonly ("fast" | "slow")[] | undefined;
}

export interface MarketDataState {
  /** Singleton WS client instance (lazy-initialized). */
  marketStreamClient: MarketStreamPort | null;
  marketStreamFactory: MarketStreamFactory | null;

  // ── Processed display data ─────────────────────────────────────────
  /** Per-symbol processed orderbook display data. */
  orderbookData: Record<string, OrderbookData>;
  /** Per-key orderbook arrival metadata (merged frame time + degraded legs). */
  orderbookMeta: Record<string, OrderbookMeta>;
  /** Per-coin mid prices. */
  allMids: Record<string, number>;
  assetCtx: Readonly<Record<string, AssetCtxSnapshot>>;
  /** Per-coin public tape, newest first and bounded by `MAX_TRADE_TICKS`. */
  trades: Readonly<Record<string, readonly TradeTick[]>>;
  /** Per-key candle data (key = "symbol:interval"). */
  candleData: Record<string, ChartDataPoint[]>;

  // ── Actions ────────────────────────────────────────────────────────

  registerMarketStreamFactory: (factory: MarketStreamFactory) => void;

  initializeStreamClient: () => MarketStreamPort;

  /** Apply an L2 book snapshot (replaces all levels for symbol). */
  applyOrderbookSnapshot: (
    symbol: string,
    levels: [L2BookLevel[], L2BookLevel[]],
    meta?: OrderbookSnapshotMeta,
  ) => void;

  /** Apply an L2 book delta (patches existing levels). */
  applyOrderbookDelta: (
    symbol: string,
    changedBids: readonly L2BookLevel[],
    changedAsks: readonly L2BookLevel[],
  ) => void;

  /** Signal that orderbook state should be replaced via REST snapshot. */
  requestOrderbookReplace: (symbol: string) => void;

  /** Bulk-replace all mid prices. */
  setAllMids: (mids: Record<string, number>) => void;

  applyAssetCtx: (coin: string, next: AssetCtxSnapshot) => void;

  /** Apply many coin contexts in one store write, skipping a fully equal batch. */
  applyAssetCtxBatch: (updates: readonly (readonly [string, AssetCtxSnapshot])[]) => void;

  /** Merge a tape batch newest-first, dropping re-delivered ticks and bounding the tape. */
  pushTrades: (coin: string, ticks: readonly TradeTick[]) => void;

  /** Append live candle data for a symbol+interval identity. */
  appendCandles: (key: string, candles: readonly ChartDataPoint[]) => void;

  /** Merge a history page; existing bars win ties so live frames never regress. */
  mergeHistoryCandles: (key: string, candles: readonly ChartDataPoint[]) => void;
}

// ── Module-level L2 raw state (Maps for O(1) delta application) ─────
// Kept outside Zustand to avoid serializing Maps through state updates.

interface RawOrderbookState {
  readonly bids: Map<string, L2BookLevel>;
  readonly asks: Map<string, L2BookLevel>;
  time: number | null;
  degraded: readonly ("fast" | "slow")[];
}

const rawOrderbookState = new Map<string, RawOrderbookState>();
const dirtySymbols = new Set<string>();
let flushRafId: number | null = null;

/** Newest `allMids` frame waiting for the next paint; frames are full snapshots. */
let pendingMids: Record<string, number> | null = null;
let midsRafId: number | null = null;

/** Trade batches waiting for the next paint, grouped per coin. */
const pendingTrades = new Map<string, TradeTick[]>();
let tradesRafId: number | null = null;

interface TradeTapeIndex {
  source: readonly TradeTick[];
  readonly tids: Set<number>;
  readonly keys: Set<string>;
  sorted: boolean;
}

/** Per-coin dedupe sets mirror the stored tape so a frame does not rebuild them. */
const tradeTapeIndex = new Map<string, TradeTapeIndex>();

/** Bounded LRU order for candle keys and orderbook symbols. */
const candleKeyOrder: string[] = [];
const orderbookSymbolOrder: string[] = [];
/** Symbols with at least one mounted `useOrderbookData` consumer. */
const activeOrderbookSubscribers = new Map<string, number>();

/** Ref-count one mounted `useOrderbookData` consumer so eviction skips it. */
function retainOrderbookSubscriber(symbol: string): void {
  activeOrderbookSubscribers.set(symbol, (activeOrderbookSubscribers.get(symbol) ?? 0) + 1);
}

/** Drop one consumer; the last unmount releases the pending orderbook frame. */
function releaseOrderbookSubscriber(symbol: string): void {
  const remaining = (activeOrderbookSubscribers.get(symbol) ?? 1) - 1;
  if (remaining > 0) {
    activeOrderbookSubscribers.set(symbol, remaining);
    return;
  }
  activeOrderbookSubscribers.delete(symbol);
  if (activeOrderbookSubscribers.size === 0) cancelScheduledFlush();
}

/** The symbol is every segment but the trailing precision or interval. */
function symbolFromKey(key: string): string {
  return decodeCandleKey(key)?.symbol ?? key;
}

function cancelScheduledFlush(): void {
  if (flushRafId === null) return;
  cancelAnimationFrame(flushRafId);
  flushRafId = null;
  dirtySymbols.clear();
}

function evictOrderbookSymbol(symbol: string): void {
  rawOrderbookState.delete(symbol);
  dirtySymbols.delete(symbol);

  const orderIndex = orderbookSymbolOrder.indexOf(symbol);
  if (orderIndex !== -1) orderbookSymbolOrder.splice(orderIndex, 1);

  useMarketDataStore.setState((state) => {
    const orderbookData = { ...state.orderbookData };
    const orderbookMeta = { ...state.orderbookMeta };
    const hadBook = symbol in orderbookData;
    const hadMeta = symbol in orderbookMeta;
    const coin = symbolFromKey(symbol);
    const hadTrades = coin !== "" && coin in state.trades;
    if (!hadBook && !hadMeta && !hadTrades) return state;
    delete orderbookData[symbol];
    delete orderbookMeta[symbol];
    if (!hadTrades) return { orderbookData, orderbookMeta };
    tradeTapeIndex.delete(coin);
    const trades = { ...state.trades };
    delete trades[coin];
    return { orderbookData, orderbookMeta, trades };
  });
}

function touchOrderbookSymbol(symbol: string): void {
  const existingIndex = orderbookSymbolOrder.indexOf(symbol);
  if (existingIndex !== -1) orderbookSymbolOrder.splice(existingIndex, 1);
  orderbookSymbolOrder.push(symbol);

  while (orderbookSymbolOrder.length > MAX_ORDERBOOK_SYMBOLS) {
    // Oldest first, never the key just touched and never a live consumer.
    const victim = orderbookSymbolOrder.find(
      (candidate) => candidate !== symbol && !activeOrderbookSubscribers.has(candidate),
    );
    if (victim !== undefined) {
      evictOrderbookSymbol(victim);
      continue;
    }
    // Every tracked book is on screen. Dropping the newcomer keeps the tracked
    // set and `rawOrderbookState` in lockstep; shifting bookkeeping without
    // deleting state is what orphaned raw books past the cap.
    if (!activeOrderbookSubscribers.has(symbol)) evictOrderbookSymbol(symbol);
    break;
  }
}

function touchCandleKey(key: string): string[] {
  const existingIndex = candleKeyOrder.indexOf(key);
  if (existingIndex !== -1) candleKeyOrder.splice(existingIndex, 1);
  candleKeyOrder.push(key);
  return candleKeyOrder.splice(0, Math.max(0, candleKeyOrder.length - MAX_CANDLE_KEYS));
}

/** Drop orderbook state for symbols whose candle keys were evicted. */
function evictRetiredSymbols(evictedKeys: readonly string[]): void {
  if (evictedKeys.length === 0) return;

  const liveSymbols = new Set(candleKeyOrder.map((key) => symbolFromKey(key)));
  for (const key of evictedKeys) {
    const symbol = symbolFromKey(key);
    if (symbol === "" || liveSymbols.has(symbol)) continue;
    // Orderbook state is keyed `${symbol}:${precision}`, so a bare symbol never
    // matches; sweep every precision tracked for the retired symbol.
    const retired = orderbookSymbolOrder.filter((candidate) => symbolFromKey(candidate) === symbol);
    for (const orderbookKey of retired) {
      if (activeOrderbookSubscribers.has(orderbookKey)) continue;
      evictOrderbookSymbol(orderbookKey);
    }
  }
}

function getOrCreateRawState(symbol: string): RawOrderbookState {
  let state = rawOrderbookState.get(symbol);
  if (!state) {
    state = { bids: new Map(), asks: new Map(), time: null, degraded: [] };
    rawOrderbookState.set(symbol, state);
  }
  touchOrderbookSymbol(symbol);
  return state;
}

const sameSideLevels = (
  current: ReadonlyMap<string, L2BookLevel>,
  next: readonly L2BookLevel[],
): boolean => {
  if (current.size !== next.length) return false;
  for (const level of next) {
    if (current.get(level.px)?.sz !== level.sz) return false;
  }
  return true;
};

const sameRawLevels = (raw: RawOrderbookState, levels: [L2BookLevel[], L2BookLevel[]]): boolean =>
  sameSideLevels(raw.bids, levels[0] ?? []) && sameSideLevels(raw.asks, levels[1] ?? []);

/**
 * Compares the visible window level by level. A top-of-book-only check misses
 * frames that move deeper levels, and those frames are never replayed.
 */
function sameLevels(
  a: readonly DisplayOrderbookLevel[],
  b: readonly DisplayOrderbookLevel[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i]?.price !== b[i]?.price || a[i]?.size !== b[i]?.size) return false;
  }
  return true;
}

/** Commit every dirty symbol in one store write; shared by rAF and the visible flush. */
function flushDirtySymbols(): void {
  if (dirtySymbols.size === 0) return;

  const updates: Record<string, OrderbookData> = {};
  for (const symbol of dirtySymbols) {
    const raw = rawOrderbookState.get(symbol);
    if (raw) {
      const rawBids = Array.from(raw.bids.values());
      const rawAsks = Array.from(raw.asks.values());
      updates[symbol] = processRawL2Levels(rawBids, rawAsks, MAX_BOOK_DEPTH);
    }
  }
  dirtySymbols.clear();

  // The full-window comparison keeps the rAF conflation useful: a dirty
  // symbol is only written when its visible book actually moved, so
  // consumers skip re-renders on frames that produce identical data.
  useMarketDataStore.setState((state) => {
    const current = state.orderbookData;
    const currentMeta = state.orderbookMeta;
    const merged: Record<string, OrderbookData> = {};
    const mergedMeta: Record<string, OrderbookMeta> = {};
    let anyChanged = false;
    for (const [symbol, data] of Object.entries(updates)) {
      const existing = current[symbol];
      if (
        existing !== undefined &&
        sameLevels(existing.bids, data.bids) &&
        sameLevels(existing.asks, data.asks)
      ) {
        continue;
      }
      merged[symbol] = data;
      const raw = rawOrderbookState.get(symbol);
      if (raw !== undefined) {
        mergedMeta[symbol] = { time: raw.time, degraded: raw.degraded };
      }
      anyChanged = true;
    }
    return anyChanged
      ? {
          orderbookData: { ...current, ...merged },
          orderbookMeta: { ...currentMeta, ...mergedMeta },
        }
      : state;
  });
}

function scheduleFlush() {
  ensureVisibilityWatcher();
  // A hidden tab does not paint, so scheduling is deferred to the visible flush.
  if (isPageHidden()) return;
  if (flushRafId !== null) return;
  flushRafId = requestAnimationFrame(() => {
    flushRafId = null;
    flushDirtySymbols();
  });
}

/**
 * Apply the newest mid map, skipping the write when no value or key changed.
 * Every `allMids` frame is a full snapshot, so the latest frame wins.
 */
function applyAllMids(mids: Record<string, number>): void {
  useMarketDataStore.setState((state) => {
    const current = state.allMids;
    const keys = Object.keys(mids);
    if (keys.length === Object.keys(current).length) {
      let changed = false;
      for (let i = 0; i < keys.length; i++) {
        if (current[keys[i]] !== mids[keys[i]]) {
          changed = true;
          break;
        }
      }
      if (!changed) return state;
    }
    return { allMids: mids };
  });
}

function sameAssetCtx(a: AssetCtxSnapshot, b: AssetCtxSnapshot): boolean {
  return (
    a.markPx === b.markPx &&
    a.prevDayPx === b.prevDayPx &&
    a.funding === b.funding &&
    a.dayNtlVlm === b.dayNtlVlm &&
    a.openInterest === b.openInterest &&
    a.oraclePx === b.oraclePx
  );
}

/** A tick without `tid` (replay/partial frames) is identified by its time, price, size, and side. */
const tradeKey = (tick: TradeTick): string => `${tick.time}:${tick.px}:${tick.sz}:${tick.side}`;

const addTickToIndex = (index: TradeTapeIndex, tick: TradeTick): void => {
  if (tick.tid === null) index.keys.add(tradeKey(tick));
  else index.tids.add(tick.tid);
};

const removeTickFromIndex = (index: TradeTapeIndex, tick: TradeTick): void => {
  if (tick.tid === null) index.keys.delete(tradeKey(tick));
  else index.tids.delete(tick.tid);
};

function buildTradeTapeIndex(tape: readonly TradeTick[]): TradeTapeIndex {
  const index: TradeTapeIndex = {
    source: tape,
    tids: new Set<number>(),
    keys: new Set<string>(),
    sorted: true,
  };
  for (let i = 0; i < tape.length; i += 1) {
    const tick = tape[i];
    if (tick === undefined) continue;
    addTickToIndex(index, tick);
    const previous = tape[i - 1];
    if (previous !== undefined && previous.time < tick.time) index.sorted = false;
  }
  return index;
}

function getTradeTapeIndex(coin: string, current: readonly TradeTick[]): TradeTapeIndex {
  const cached = tradeTapeIndex.get(coin);
  if (cached !== undefined && cached.source === current) return cached;
  const built = buildTradeTapeIndex(current);
  tradeTapeIndex.set(coin, built);
  return built;
}

function mergeTradesUnsorted(
  coin: string,
  current: readonly TradeTick[],
  fresh: readonly TradeTick[],
): readonly TradeTick[] | null {
  const merged = [...current, ...fresh];
  merged.sort((a, b) => b.time - a.time);
  const bounded = merged.slice(0, MAX_TRADE_TICKS);
  const unchanged =
    bounded.length === current.length && bounded.every((tick, index) => tick === current[index]);
  if (unchanged) return null;
  tradeTapeIndex.set(coin, buildTradeTapeIndex(bounded));
  return bounded;
}

function mergeTrades(
  coin: string,
  current: readonly TradeTick[],
  incoming: readonly TradeTick[],
): readonly TradeTick[] | null {
  const index = getTradeTapeIndex(coin, current);
  const batchTids = new Set<number>();
  const batchKeys = new Set<string>();
  const fresh: TradeTick[] = [];

  for (const tick of incoming) {
    if (tick.tid === null) {
      const key = tradeKey(tick);
      if (index.keys.has(key) || batchKeys.has(key)) continue;
      batchKeys.add(key);
    } else {
      if (index.tids.has(tick.tid) || batchTids.has(tick.tid)) continue;
      batchTids.add(tick.tid);
    }
    fresh.push(tick);
  }

  if (fresh.length === 0) return null;
  if (!index.sorted) return mergeTradesUnsorted(coin, current, fresh);

  let freshSorted = true;
  for (let i = 1; i < fresh.length; i += 1) {
    const previous = fresh[i - 1];
    const currentTick = fresh[i];
    if (previous !== undefined && currentTick !== undefined && previous.time < currentTick.time) {
      freshSorted = false;
      break;
    }
  }
  if (!freshSorted) fresh.sort((a, b) => b.time - a.time);

  const result: TradeTick[] = [];
  let currentIndex = 0;
  let freshIndex = 0;
  while (
    result.length < MAX_TRADE_TICKS &&
    currentIndex < current.length &&
    freshIndex < fresh.length
  ) {
    const left = current[currentIndex];
    const right = fresh[freshIndex];
    if (left === undefined || right === undefined) break;
    if (left.time >= right.time) {
      result.push(left);
      currentIndex += 1;
    } else {
      result.push(right);
      freshIndex += 1;
    }
  }
  while (result.length < MAX_TRADE_TICKS && currentIndex < current.length) {
    const left = current[currentIndex];
    if (left === undefined) break;
    result.push(left);
    currentIndex += 1;
  }
  while (result.length < MAX_TRADE_TICKS && freshIndex < fresh.length) {
    const right = fresh[freshIndex];
    if (right === undefined) break;
    result.push(right);
    freshIndex += 1;
  }

  // Every fresh tick sorted at or below a full tape is dropped by the bound.
  if (
    freshIndex === 0 &&
    current.length <= MAX_TRADE_TICKS &&
    result.every((tick, position) => tick === current[position])
  ) {
    return null;
  }

  for (let i = currentIndex; i < current.length; i += 1) {
    const dropped = current[i];
    if (dropped !== undefined) removeTickFromIndex(index, dropped);
  }
  for (let i = 0; i < freshIndex; i += 1) {
    const added = fresh[i];
    if (added !== undefined) addTickToIndex(index, added);
  }
  index.source = result;
  return result;
}

function flushPendingTrades(): void {
  if (pendingTrades.size === 0) return;
  const entries = [...pendingTrades];
  pendingTrades.clear();
  useMarketDataStore.setState((state) => {
    let trades: Record<string, readonly TradeTick[]> | null = null;
    for (const [coin, ticks] of entries) {
      const merged = mergeTrades(coin, state.trades[coin] ?? [], ticks);
      if (merged === null) continue;
      trades ??= { ...state.trades };
      trades[coin] = merged;
    }
    return trades === null ? state : { trades };
  });
}

function scheduleTradesFlush(): void {
  ensureVisibilityWatcher();
  if (isPageHidden()) return;
  if (typeof requestAnimationFrame !== "function") {
    flushPendingTrades();
    return;
  }
  if (tradesRafId !== null) return;
  tradesRafId = requestAnimationFrame(() => {
    tradesRafId = null;
    flushPendingTrades();
  });
}

function cancelTradesFrame(): void {
  if (tradesRafId === null) return;
  if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(tradesRafId);
  tradesRafId = null;
}

/** Drop queued trade frames and pending ticks (idempotent). */
export function cancelTradesFlush(): void {
  cancelTradesFrame();
  pendingTrades.clear();
}

/** Apply the newest pending mid snapshot, if any. */
function commitPendingMids(): void {
  const next = pendingMids;
  pendingMids = null;
  if (next !== null) applyAllMids(next);
}

/** Coalesce every `allMids` write in one frame into a single store commit. */
function scheduleAllMids(mids: Record<string, number>): void {
  pendingMids = mids;
  ensureVisibilityWatcher();
  // Hidden tabs keep only the newest snapshot and commit it on visible.
  if (isPageHidden()) return;
  if (typeof requestAnimationFrame !== "function") {
    commitPendingMids();
    return;
  }
  if (midsRafId !== null) return;
  midsRafId = requestAnimationFrame(() => {
    midsRafId = null;
    commitPendingMids();
  });
}

/** Cancel a queued `allMids` frame and drop the pending snapshot (idempotent). */
export function cancelMidsFlush(): void {
  if (midsRafId !== null) {
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(midsRafId);
    midsRafId = null;
  }
  pendingMids = null;
}

/** One flush of everything that accumulated while the tab was hidden. */
function flushPendingOnVisible(): void {
  flushDirtySymbols();
  if (midsRafId !== null) {
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(midsRafId);
    midsRafId = null;
  }
  commitPendingMids();
  cancelTradesFrame();
  flushPendingTrades();
}

let visibilityWatcherAttached = false;
let visibilityHidden = isPageHidden();

/**
 * One module-lifetime listener, never per render. Hiding cancels scheduled
 * work; becoming visible flushes the accumulated state exactly once. Repeated
 * notifications for the same state are ignored so pending frames survive.
 */
function ensureVisibilityWatcher(): void {
  if (visibilityWatcherAttached) return;
  if (typeof document === "undefined" || typeof document.addEventListener !== "function") return;
  visibilityWatcherAttached = true;
  visibilityHidden = isPageHidden();
  onPageVisibilityChange((hidden) => {
    if (hidden === visibilityHidden) return;
    visibilityHidden = hidden;
    if (hidden) {
      cancelScheduledFlush();
      cancelMidsFlush();
      cancelTradesFrame();
      return;
    }
    flushPendingOnVisible();
  });
}

// One module-level listener: registering per render would leak a handler per mount.
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", cancelMidsFlush);
  window.addEventListener("pagehide", cancelTradesFlush);
}

// ── Store ────────────────────────────────────────────────────────────

export const useMarketDataStore = create<MarketDataState>()(
  subscribeWithSelector((set, get) => ({
    marketStreamClient: null,
    marketStreamFactory: null,
    orderbookData: {},
    orderbookMeta: {},
    allMids: {},
    assetCtx: {},
    trades: {},
    candleData: {},

    registerMarketStreamFactory: (factory) => {
      set({ marketStreamFactory: factory });
    },

    // ── Initialize WS client singleton ──────────────────────────
    initializeStreamClient: () => {
      const existing = get().marketStreamClient;
      if (existing) return existing;
      const factory = get().marketStreamFactory;
      if (factory === null) throw new Error("Market stream factory is not registered");
      const client = factory();
      set({ marketStreamClient: client });
      return client;
    },

    // ── L2 Snapshot ─────────────────────────────────────────────
    applyOrderbookSnapshot: (symbol, levels, meta) => {
      const time = meta?.time;
      const previous = rawOrderbookState.get(symbol);
      if (
        time !== undefined &&
        previous !== undefined &&
        previous.time !== null &&
        time < previous.time
      ) {
        return;
      }
      if (previous !== undefined && sameRawLevels(previous, levels)) return;
      const raw = getOrCreateRawState(symbol);
      if (time !== undefined) raw.time = time;
      if (meta?.degraded !== undefined) raw.degraded = meta.degraded;
      replaceBookLevels(raw.bids, levels[0] ?? []);
      replaceBookLevels(raw.asks, levels[1] ?? []);
      dirtySymbols.add(symbol);
      scheduleFlush();
    },

    // ── L2 Delta ────────────────────────────────────────────────
    applyOrderbookDelta: (symbol, changedBids, changedAsks) => {
      const raw = getOrCreateRawState(symbol);
      let changed = false;

      for (const change of changedBids) {
        if (isZeroLevelSize(change.sz)) {
          if (raw.bids.delete(change.px)) changed = true;
        } else {
          // Skip update if size hasn't changed — avoids unnecessary flushes
          const old = raw.bids.get(change.px);
          if (old?.sz !== change.sz) {
            raw.bids.set(change.px, change);
            changed = true;
          }
        }
      }

      for (const change of changedAsks) {
        if (isZeroLevelSize(change.sz)) {
          if (raw.asks.delete(change.px)) changed = true;
        } else {
          const old = raw.asks.get(change.px);
          if (old?.sz !== change.sz) {
            raw.asks.set(change.px, change);
            changed = true;
          }
        }
      }

      if (!changed) return;

      dirtySymbols.add(symbol);
      scheduleFlush();
    },

    // ── Request replace ─────────────────────────────────────────
    requestOrderbookReplace: (symbol) => {
      touchOrderbookSymbol(symbol);
    },

    // ── All mids ────────────────────────────────────────────────
    setAllMids: (mids) => {
      scheduleAllMids(mids);
    },

    applyAssetCtx: (coin, next) => {
      get().applyAssetCtxBatch([[coin, next]]);
    },

    applyAssetCtxBatch: (updates) => {
      if (updates.length === 0) return;
      set((state) => {
        let merged: Record<string, AssetCtxSnapshot> | null = null;
        for (const [coin, snapshot] of updates) {
          const existing = (merged ?? state.assetCtx)[coin];
          if (existing !== undefined && sameAssetCtx(existing, snapshot)) continue;
          merged ??= { ...state.assetCtx };
          merged[coin] = snapshot;
        }
        return merged === null ? state : { assetCtx: merged };
      });
    },

    // ── Public tape ─────────────────────────────────────────────
    pushTrades: (coin, ticks) => {
      if (coin === "" || ticks.length === 0) return;
      const pending = pendingTrades.get(coin);
      if (pending === undefined) {
        pendingTrades.set(coin, [...ticks]);
      } else {
        for (const tick of ticks) pending.push(tick);
      }
      scheduleTradesFlush();
    },

    // ── Candle append (O(n) merge of time-sorted arrays) ────────
    appendCandles: (key, candles) => {
      const evictedKeys = touchCandleKey(key);
      set((state) => {
        const existing = state.candleData[key] ?? [];
        const merged = mergeSortedBars(existing, candles, false);
        const hasEvictedKey = evictedKeys.some((evictedKey) => evictedKey in state.candleData);
        if (merged === existing && !hasEvictedKey && existing.length <= MAX_BUFFERED_CANDLES) {
          return state;
        }
        return { candleData: writeCandleKey(state.candleData, key, merged, evictedKeys) };
      });
      evictRetiredSymbols(evictedKeys);
    },

    // ── History merge: stored bars win ties, live frames are never regressed ──
    mergeHistoryCandles: (key, candles) => {
      const evictedKeys = touchCandleKey(key);
      set((state) => {
        const existing = state.candleData[key] ?? [];
        const merged = mergeSortedBars(existing, candles, true);
        const hasEvictedKey = evictedKeys.some((evictedKey) => evictedKey in state.candleData);
        if (merged === existing && !hasEvictedKey && existing.length <= MAX_BUFFERED_CANDLES) {
          return state;
        }
        return { candleData: writeCandleKey(state.candleData, key, merged, evictedKeys) };
      });
      evictRetiredSymbols(evictedKeys);
    },
  })),
);

// ── Field-scoped selector hooks ──────────────────────────────────────
// Components subscribe to only the slice they render.

/** Subscribe to processed orderbook data for a single symbol. */
export const useOrderbookData = (symbol: string): OrderbookData | undefined => {
  const data = useMarketDataStore((s) => s.orderbookData[symbol]);

  useEffect(() => {
    retainOrderbookSubscriber(symbol);
    return () => {
      releaseOrderbookSubscriber(symbol);
    };
  }, [symbol]);

  return data;
};

/** Subscribe to one coin's mid; a tick for another coin never re-renders the caller. */
export const useStoredMidPrice = (coin: string): number | undefined =>
  useMarketDataStore((s) => (coin === "" ? undefined : s.allMids[coin]));

export const useAssetCtx = (coin: string): AssetCtxSnapshot | undefined =>
  useMarketDataStore((s) => s.assetCtx[coin]);

/** Subscribe to the public tape of one coin; a tick for another coin never re-renders the caller. */
export const useTrades = (coin: string): readonly TradeTick[] | undefined =>
  useMarketDataStore((s) => (coin === "" ? undefined : s.trades[coin]));

/** Subscribe to candle data for a given key (e.g. "BTC:1m"). */
export const useCandleData = (key: string): ChartDataPoint[] | undefined =>
  useMarketDataStore((s) => s.candleData[key]);
