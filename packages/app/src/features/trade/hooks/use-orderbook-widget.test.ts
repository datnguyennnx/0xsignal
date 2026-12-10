/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { RAW_PRICE_NSIG_FIGS } from "@/core/utils/formatters";
import type { DisplayOrderbookLevel, OrderbookData } from "@/core/utils/hyperliquid";
import { deriveOrderbookWidgetView } from "./use-orderbook-widget";

const level = (price: number): DisplayOrderbookLevel => ({ price, size: 1, total: 1 });

const book = (bids: number[], asks: number[]): OrderbookData => ({
  bids: bids.map(level),
  asks: asks.map(level),
  spread: 0,
  spreadPercent: 0,
  midPrice: 0,
});

describe("deriveOrderbookWidgetView", () => {
  test("no book data is pending, and a frame without levels is empty", () => {
    expect(
      deriveOrderbookWidgetView({ orderbook: undefined, error: null, effectiveNSigFigs: null }),
    ).toEqual({ status: "loading", displayNSigFigs: RAW_PRICE_NSIG_FIGS });

    expect(
      deriveOrderbookWidgetView({ orderbook: book([], []), error: null, effectiveNSigFigs: 4 }),
    ).toEqual({ status: "empty", displayNSigFigs: 4 });
  });

  test("a book with both sides is ready and carries the book", () => {
    const orderbook = book([100, 99], [101, 102]);

    expect(deriveOrderbookWidgetView({ orderbook, error: null, effectiveNSigFigs: 4 })).toEqual({
      status: "ready",
      orderbook,
      displayNSigFigs: 4,
    });
  });

  test("a precision outside the selector list flows through unchanged", () => {
    const orderbook = book([100], [101]);
    const view = deriveOrderbookWidgetView({ orderbook, error: null, effectiveNSigFigs: 9 });

    expect(view).toEqual({ status: "ready", orderbook, displayNSigFigs: 9 });
  });

  test("an error holds until a renderable book arrives", () => {
    expect(
      deriveOrderbookWidgetView({
        orderbook: undefined,
        error: "socket closed",
        effectiveNSigFigs: 5,
      }),
    ).toEqual({ status: "error", description: "socket closed", displayNSigFigs: 5 });

    expect(
      deriveOrderbookWidgetView({
        orderbook: book([], []),
        error: "socket closed",
        effectiveNSigFigs: 5,
      }),
    ).toEqual({ status: "error", description: "socket closed", displayNSigFigs: 5 });

    expect(
      deriveOrderbookWidgetView({
        orderbook: book([100], [101]),
        error: "socket closed",
        effectiveNSigFigs: 5,
      }),
    ).toEqual({
      status: "ready",
      orderbook: book([100], [101]),
      displayNSigFigs: 5,
    });
  });
});
