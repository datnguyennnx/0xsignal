import {
  WHALE_POSITIONS_LIMIT_MAX,
  type WhaleCoinSummary,
  type WhalePositionsApiResponse,
  type WhalePositionsQuery,
} from "@0xsignal/shared";
import { API_BASE, fetchJson } from "./client";

export function getPositions(params?: WhalePositionsQuery): Promise<WhalePositionsApiResponse> {
  const query = new URLSearchParams();
  if (params?.symbol !== undefined) query.set("symbol", params.symbol);
  if (params?.side !== undefined) query.set("side", params.side);
  if (params?.pnlMin !== undefined) query.set("pnlMin", String(params.pnlMin));
  if (params?.pnlMax !== undefined) query.set("pnlMax", String(params.pnlMax));
  if (params?.fundingMin !== undefined) query.set("fundingMin", String(params.fundingMin));
  if (params?.sort !== undefined) query.set("sort", params.sort);
  if (params?.limit !== undefined) query.set("limit", String(params.limit));
  if (params?.cursor !== undefined) query.set("cursor", params.cursor);
  const qs = query.toString();
  return fetchJson<WhalePositionsApiResponse>(`${API_BASE}/whales/positions?${qs}`);
}

/**
 * One coin's tracked positions. `whale_positions` is keyed `(user_address, coin)`,
 * so the endpoint's 200-row cap covers a single coin in one page.
 */
export function getCoinPositions(coin: string): Promise<WhalePositionsApiResponse> {
  return getPositions({ symbol: coin, limit: WHALE_POSITIONS_LIMIT_MAX });
}

interface CoinSummaryParams {
  coin: string;
  markPx?: number | null | undefined;
  perSide?: number | undefined;
  address?: string | undefined;
}

export function getCoinSummary(params: CoinSummaryParams): Promise<WhaleCoinSummary> {
  const query = new URLSearchParams({ coin: params.coin });
  if (params.markPx !== undefined && params.markPx !== null) {
    query.set("markPx", String(params.markPx));
  }
  if (params.perSide !== undefined) query.set("perSide", String(params.perSide));
  if (params.address !== undefined) query.set("address", params.address);
  return fetchJson<WhaleCoinSummary>(`${API_BASE}/whales/coin-summary?${query.toString()}`);
}
