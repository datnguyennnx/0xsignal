import { lazy, Suspense, useMemo, type JSX } from "react";
import { useParams } from "react-router";

import { ErrorState } from "@/components/error-state";
import { Region } from "@/components/region";
import type { PanelComponentProps } from "@/components/side-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCompactUsd, formatFundingPercent } from "@/core/utils/formatters";
import { useWhaleClearinghouseState } from "@/features/portfolio/hooks/use-portfolio-data";
import { useLiveMidPrice } from "@/features/trade/hooks/use-all-mids";

import { useCoinAsset } from "../hooks/use-coin-asset";
import { useCoinMarket } from "../hooks/use-coin-market";
import { useWhaleCoinSummary } from "../hooks/use-whale-coin-summary";
import {
  crowdState,
  deriveChange24h,
  resolveMidKey,
  toWhaleCards,
  toWhaleRows,
  trackedInterestAnchor,
} from "../lib/coin-models";
import { normalizeWhaleSymbol } from "../lib/whale-symbol";
import { WhaleVolumeCard } from "./whale-volume-card";

// Kept dynamic: the panel is in the entry chunk, so neither recharts surface
// may be imported statically here.
const CoinPriceChart = lazy(() =>
  import("./coin-price-chart").then((chartModule) => ({ default: chartModule.CoinPriceChart })),
);
const LongShortDonut = lazy(() =>
  import("./long-short-donut").then((donutModule) => ({ default: donutModule.LongShortDonut })),
);

const SKELETON_ROWS = ["coin-context-1", "coin-context-2", "coin-context-3"] as const;
const GROUP_CLASS = "flex flex-col gap-inline";
const GROUP_LABEL_CLASS = "type-label font-normal text-muted-foreground";
const CAPTION_CLASS = "type-data text-muted-foreground";

interface MarketStatsProps {
  fundingRate: number | null;
  openInterestUsd: number | null;
  dayNtlVlm: number | null;
}

function GroupLabel({ children }: { children: string }): JSX.Element {
  return <h3 className={GROUP_LABEL_CLASS}>{children}</h3>;
}

function StatRow({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="flex items-baseline justify-between gap-inline">
      <dt className="type-label text-muted-foreground">{label}</dt>
      <dd className="type-data tabular-nums">{value}</dd>
    </div>
  );
}

function MarketStats({ fundingRate, openInterestUsd, dayNtlVlm }: MarketStatsProps): JSX.Element {
  return (
    <section className={GROUP_CLASS}>
      <GroupLabel>Market</GroupLabel>
      <dl className="flex flex-col gap-inline">
        <StatRow label="Funding" value={formatFundingPercent(fundingRate)} />
        <StatRow label="Open interest" value={formatCompactUsd(openInterestUsd)} />
        <StatRow label="24h volume" value={formatCompactUsd(dayNtlVlm)} />
      </dl>
    </section>
  );
}

export function CoinContextPanel({ id }: PanelComponentProps): JSX.Element {
  // Verbatim: the route id is the query key and the lookup key, so `kPEPE` and
  // `xyz:GOLD` must not be case-folded or stripped on the way to the API.
  const coin = id.trim();
  const { address } = useParams<{ address: string }>();
  const whaleAddress = address === undefined || address === "" ? null : address;

  const { asset, liveMarkPx, markPx, prevDayPx, fundingRate, dayNtlVlm, openInterest } =
    useCoinAsset(coin);
  const liveMid = useLiveMidPrice(resolveMidKey(asset)) ?? null;
  const liveMark = liveMarkPx ?? liveMid ?? markPx;
  const change24h = deriveChange24h(liveMid ?? liveMark, prevDayPx);
  const view = useWhaleCoinSummary({
    coin,
    address: whaleAddress ?? undefined,
    markPx: liveMark,
  });
  // Hyperliquid reports open interest in coin units; USD = units × mark.
  const openInterestUsd =
    openInterest === null || liveMark === null ? null : openInterest * liveMark;
  const { rows, data: marketData, isLoading, isError, refetch } = useCoinMarket(coin);
  const whaleBreakdown = useMemo(() => toWhaleRows(rows), [rows]);
  const { data: clearinghouse } = useWhaleClearinghouseState(whaleAddress ?? undefined);
  // The whale's own row, not the crowd page: the subject may sit outside the
  // fetched ladder, and the dialog still pins its liquidation.
  const subjectPosition = clearinghouse?.assetPositions.find(
    ({ position }) => normalizeWhaleSymbol(position.coin) === normalizeWhaleSymbol(coin),
  )?.position;

  if (coin === "") {
    return (
      <ErrorState
        title="Unable to load coin"
        description="This panel needs a coin symbol. Close it and pick a coin from the table."
      />
    );
  }

  // The crowd page owns the panel only while the subject has nothing to draw.
  const state = crowdState({
    coin,
    rows,
    hasSubject: subjectPosition !== undefined,
    hasData: marketData !== undefined,
    isPending: isLoading || view.isLoading,
    isError,
  });

  const whaleCards = toWhaleCards(whaleBreakdown, whaleAddress, view.subject);
  const anchor = trackedInterestAnchor(
    view.race.long.notionalUsd,
    view.race.short.notionalUsd,
    openInterestUsd,
  );

  return (
    <Region
      state={state}
      label={`${coin} tracked positions`}
      className="flex flex-col gap-panel"
      skeleton={
        <div className="flex h-full flex-col gap-inline">
          {SKELETON_ROWS.map((key) => (
            <Skeleton key={key} className="h-(--row-table) w-full" />
          ))}
        </div>
      }
      empty={{
        title: `No ${coin} positions`,
        description: "No tracked whale positions on this coin. Pick another coin from the table.",
      }}
      error={{
        title: `Unable to load ${coin} positions`,
        retry: () => {
          void refetch();
        },
      }}
    >
      {() => (
        <>
          <header>
            <Suspense fallback={null}>
              <CoinPriceChart
                coin={coin}
                liveMid={liveMid}
                change24h={change24h}
                markPx={liveMarkPx ?? markPx}
                view={view}
                address={whaleAddress ?? undefined}
                subjectPosition={subjectPosition}
              />
            </Suspense>
          </header>
          <MarketStats
            fundingRate={fundingRate}
            openInterestUsd={openInterestUsd}
            dayNtlVlm={dayNtlVlm}
          />
          <section className={GROUP_CLASS}>
            <GroupLabel>Tracked split</GroupLabel>
            <Suspense fallback={null}>
              <LongShortDonut
                long={{
                  notional: view.race.long.notionalUsd,
                  count: view.race.long.positions,
                }}
                short={{
                  notional: view.race.short.notionalUsd,
                  count: view.race.short.positions,
                }}
              />
            </Suspense>
            {anchor !== null && <p className={CAPTION_CLASS}>{anchor}</p>}
          </section>
          {whaleCards.whales.length > 0 && (
            <section className={GROUP_CLASS}>
              <GroupLabel>Whales</GroupLabel>
              <WhaleVolumeCard
                whales={whaleCards.whales}
                subjectAddress={whaleCards.subjectAddress}
                subjectMeta={whaleCards.subjectMeta}
              />
            </section>
          )}
        </>
      )}
    </Region>
  );
}
