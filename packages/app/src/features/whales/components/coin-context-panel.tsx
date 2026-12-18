import { lazy, memo, Suspense, useMemo, type JSX } from "react";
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
  resolveHeaderPrice,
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

interface SplitSide {
  notional: number;
  count: number;
}

function TrackedSplitDonut({ long, short }: { long: SplitSide; short: SplitSide }): JSX.Element {
  return <LongShortDonut long={long} short={short} />;
}

const MemoTrackedSplitDonut = memo(TrackedSplitDonut);
const MemoWhaleVolumeCard = memo(WhaleVolumeCard);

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

function CoinContextSkeleton(): JSX.Element {
  return (
    <div aria-busy="true" className="flex h-full flex-col gap-panel">
      <header className="flex flex-col gap-inline">
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-inline">
            <Skeleton className="h-[1.35em] w-20 type-title" />
            <Skeleton className="h-[1.35em] w-16 type-data" />
          </div>
          <div className="flex items-baseline justify-between gap-inline">
            <Skeleton className="h-[1.15em] w-28 type-heading" />
            <Skeleton className="h-[1.35em] w-12 type-data" />
          </div>
        </div>
        <Skeleton className="h-(--sparkline-h) w-full" />
        <div className="flex items-baseline justify-between gap-inline">
          <Skeleton className="h-[1.2em] w-1/2 type-label" />
          <Skeleton className="h-[1.2em] w-14 type-label" />
        </div>
      </header>

      <section className={GROUP_CLASS}>
        <Skeleton className="h-[1.2em] w-14 type-label" />
        <div className="flex flex-col gap-inline">
          {SKELETON_ROWS.map((key) => (
            <div key={key} className="flex items-baseline justify-between gap-inline">
              <Skeleton className="h-[1.2em] w-20 type-label" />
              <Skeleton className="h-[1.35em] w-16 type-data" />
            </div>
          ))}
        </div>
      </section>

      <section className={GROUP_CLASS}>
        <Skeleton className="h-[1.2em] w-24 type-label" />
        <div className="flex flex-col items-center gap-inline">
          <Skeleton className="aspect-square w-(--donut-size) max-w-full rounded-full" />
          <Skeleton className="h-[1.2em] w-1/2 type-label" />
        </div>
        <Skeleton className="h-[1.35em] w-2/3 type-data" />
      </section>

      <section className={GROUP_CLASS}>
        <Skeleton className="h-[1.2em] w-16 type-label" />
        <Skeleton className="h-10 w-full rounded-(--r-inner) [--r-inner:var(--radius-control)]" />
      </section>
    </div>
  );
}

export function CoinContextPanel({ id }: PanelComponentProps): JSX.Element {
  // Verbatim: the route id is the query key and the lookup key, so `kPEPE` and
  // `xyz:GOLD` must not be case-folded or stripped on the way to the API.
  const coin = id.trim();
  const { address } = useParams<{ address: string }>();
  const whaleAddress = address === undefined || address === "" ? null : address;

  const { asset, liveMarkPx, prevDayPx, fundingRate, dayNtlVlm, openInterest } = useCoinAsset(coin);
  const liveMid = useLiveMidPrice(resolveMidKey(asset)) ?? null;
  const livePrice = resolveHeaderPrice(liveMid, liveMarkPx);
  const change24h = deriveChange24h(livePrice, prevDayPx);
  const view = useWhaleCoinSummary({
    coin,
    address: whaleAddress ?? undefined,
    markPx: livePrice,
  });
  // Hyperliquid reports open interest in coin units; USD = units × mark.
  const openInterestUsd =
    openInterest === null || livePrice === null ? null : openInterest * livePrice;
  // Retained: the summary caps topPositions at 10, while the whale cards need
  // the full coin position list to append a subject row outside the top ten.
  const { rows, data: marketData, isLoading, isError, refetch } = useCoinMarket(coin);
  const whaleBreakdown = useMemo(() => toWhaleRows(rows), [rows]);
  const whaleCards = useMemo(
    () => toWhaleCards(whaleBreakdown, whaleAddress, view.subject),
    [whaleBreakdown, whaleAddress, view.subject],
  );
  const longSplit = useMemo(
    () => ({ notional: view.race.long.notionalUsd, count: view.race.long.positions }),
    [view.race.long.notionalUsd, view.race.long.positions],
  );
  const shortSplit = useMemo(
    () => ({ notional: view.race.short.notionalUsd, count: view.race.short.positions }),
    [view.race.short.notionalUsd, view.race.short.positions],
  );
  const anchor = useMemo(
    () =>
      trackedInterestAnchor(
        view.race.long.notionalUsd,
        view.race.short.notionalUsd,
        openInterestUsd,
      ),
    [view.race.long.notionalUsd, view.race.short.notionalUsd, openInterestUsd],
  );
  const { data: clearinghouse } = useWhaleClearinghouseState(whaleAddress ?? undefined);
  // The whale's own row, not the crowd page: the subject may sit outside the
  // fetched ladder, and the dialog still pins its liquidation.
  const subjectPosition = useMemo(
    () =>
      clearinghouse?.assetPositions.find(
        ({ position }) => normalizeWhaleSymbol(position.coin) === normalizeWhaleSymbol(coin),
      )?.position,
    [clearinghouse, coin],
  );
  // The crowd page owns the panel only while the subject has nothing to draw.
  const state = useMemo(
    () =>
      crowdState({
        coin,
        rows,
        hasSubject: subjectPosition !== undefined,
        hasData: marketData !== undefined,
        isPending: isLoading || view.isLoading,
        isError,
      }),
    [coin, rows, subjectPosition, marketData, isLoading, view.isLoading, isError],
  );

  if (coin === "") {
    return (
      <ErrorState
        title="Unable to load coin"
        description="This panel needs a coin symbol. Close it and pick a coin from the table."
      />
    );
  }

  return (
    <Region
      state={state}
      label={`${coin} tracked positions`}
      className="flex flex-col gap-panel"
      skeleton={<CoinContextSkeleton />}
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
                key={coin}
                coin={coin}
                liveMid={liveMid}
                liveMarkPx={liveMarkPx}
                change24h={change24h}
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
              <MemoTrackedSplitDonut long={longSplit} short={shortSplit} />
            </Suspense>
            {anchor !== null && <p className={CAPTION_CLASS}>{anchor}</p>}
          </section>
          {whaleCards.whales.length > 0 && (
            <section className={GROUP_CLASS}>
              <GroupLabel>Whales</GroupLabel>
              <MemoWhaleVolumeCard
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
