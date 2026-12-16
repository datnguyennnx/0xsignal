import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router";

import { openConnectWallet, warmConnectDialog } from "@/components/connect-wallet-loader";
import { useTradeList } from "@/features/trade/hooks/use-trade-list";
import { buildMarketRows, selectMarketRows } from "@/features/trade/lib/market-row-data";
import { normalizeSearch } from "@/features/trade/utils/trade-dropdown";
import { SEARCH_PAGES, type MobilePage } from "@/lib/mobile-page-index";
import { defaultInstrumentPath } from "@/lib/route-registry";
import { CONNECT_WALLET_KEYS } from "@/stores/use-app-store";

const SEARCH_PAGE_KEYS = SEARCH_PAGES.map((page) => ({
  page,
  haystack: normalizeSearch(`${page.label} ${page.description}`),
}));

export function useSearchData() {
  const navigate = useNavigate();
  const { key: historyKey } = useLocation();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [starredKeys, setStarredKeys] = useState<ReadonlySet<string>>(() => new Set());
  const { data, state, refetch } = useTradeList(true);

  const marketRows = useMemo(() => buildMarketRows(data?.assets ?? []), [data]);
  const markets = useMemo(
    () => selectMarketRows(marketRows, "all", deferredQuery, "volume", true),
    [marketRows, deferredQuery],
  );
  const pages = useMemo(() => {
    const needle = normalizeSearch(deferredQuery);
    if (needle === "") return SEARCH_PAGES;
    return SEARCH_PAGE_KEYS.filter((entry) => entry.haystack.includes(needle)).map(
      (entry) => entry.page,
    );
  }, [deferredQuery]);

  const isLoading = state.status === "loading" || state.status === "idle";
  const isError = state.status === "error";
  const hasResults = pages.length > 0 || markets.length > 0;

  const clearQuery = useCallback(() => {
    setQuery("");
  }, []);

  const toggleStar = useCallback((key: string) => {
    setStarredKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const refetchMarkets = useCallback(() => {
    void refetch();
  }, [refetch]);

  const goBack = useCallback(() => {
    if (historyKey === "default") {
      void navigate(defaultInstrumentPath(), { replace: true });
      return;
    }
    void navigate(-1);
  }, [historyKey, navigate]);

  const selectMarket = useCallback(
    (asset: { rawCoin: string }) => {
      void navigate(`/trade/${asset.rawCoin}`);
    },
    [navigate],
  );

  const warmPage = useCallback((page: MobilePage) => {
    if (page.action === "connect-wallet") warmConnectDialog();
  }, []);

  const selectPage = useCallback(
    (page: MobilePage) => {
      if (page.action === "connect-wallet") {
        openConnectWallet(CONNECT_WALLET_KEYS.nav);
        return;
      }
      if (page.href !== undefined) void navigate(page.href);
    },
    [navigate],
  );

  return {
    query,
    deferredQuery,
    setQuery,
    clearQuery,
    markets,
    pages,
    isLoading,
    isError,
    hasResults,
    starredKeys,
    toggleStar,
    refetchMarkets,
    goBack,
    selectMarket,
    selectPage,
    warmPage,
  };
}
