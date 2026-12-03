import { lazy, Suspense, useMemo, type JSX } from "react";
import type { WhalePosition, WhaleSubjectRank } from "@0xsignal/shared";
import { useParams } from "react-router";

import { ErrorState } from "@/components/error-state";
import { Region } from "@/components/region";
import type { PanelComponentProps } from "@/components/side-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCompactUsd, formatFundingPercent } from "@/core/utils/formatters";
import { useWhaleClearinghouseState } from "@/features/portfolio/hooks/use-portfolio-data";
import { useMidPrice } from "@/features/trade/hooks/use-all-mids";
import { toAsyncState, type AsyncState } from "@/lib/async-state";

import { deriveChange24h, resolveMidKey, useCoinAsset } from "../hooks/use-coin-asset";
import { trackedInterestAnchor, useCoinMarket } from "../hooks/use-coin-market";
import { useWhaleCoinSummary } from "../hooks/use-whale-coin-summary";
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
const WHALE_LIMIT = 10;

interface MarketStatsSource {
  funding: string;
  openInterest: string;
  dayNtlVlm: string;
}

function toNumber(value: string | undefined): number | null {
  if (value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function GroupLabel({ children }: { children: string }): JSX.Element {
  return <h3 className={GROUP_LABEL_CLASS}>{children}</h3>;
}

interface WhaleAggregate {
  long: number;
  short: number;
  firstSide: "long" | "short";
}

interface WhaleRow {
  address: string;
  side: "long" | "short";
  notional: number;
}

/** One row per whale: its own split picks the side, a tie falling back to its first position. */
function toWhaleRows(rows: readonly WhalePosition[]): WhaleRow[] {
  const whales = new Map<string, WhaleAggregate>();

  for (const row of rows) {
    const side: "long" | "short" = row.side === "buy" ? "long" : "short";
    const key = row.userAddress.toLowerCase();
    const whale = whales.get(key);

    if (whale === undefined) {
      whales.set(key, {
        long: side === "long" ? row.notionalUsd : 0,
        short: side === "short" ? row.notionalUsd : 0,
        firstSide: side,
      });
      continue;
    }

    if (side === "long") whale.long += row.notionalUsd;
    else whale.short += row.notionalUsd;
  }

  return [...whales]
    .map(([address, whale]) => ({
      address,
      side:
        whale.long === whale.short ? whale.firstSide : whale.long > whale.short ? "long" : "short",
      notional: whale.long + whale.short,
    }))
    .toSorted((a, b) => b.notional - a.notional);
}

function StatRow({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="flex items-baseline justify-between gap-inline">
      <dt className="type-label text-muted-foreground">{label}</dt>
      <dd className="type-data tabular-nums">{value}</dd>
    </div>
  );
}

function MarketStats({
  asset,
  openInterestUsd,
}: {
  asset: MarketStatsSource | undefined;
  openInterestUsd: number | null;
}): JSX.Element {
  return (
    <section className={GROUP_CLASS}>
      <GroupLabel>Market</GroupLabel>
      <dl className="flex flex-col gap-inline">
        <StatRow label="Funding" value={formatFundingPercent(toNumber(asset?.funding))} />
        <StatRow label="Open interest" value={formatCompactUsd(openInterestUsd)} />
        <StatRow label="24h volume" value={formatCompactUsd(toNumber(asset?.dayNtlVlm))} />
      </dl>
    </section>
  );
}

interface WhaleCards {
  whales: readonly WhaleRow[];
  subjectAddress: string | undefined;
  subjectMeta:
    | {
        rank: number;
        total: number;
        side: "long" | "short";
        sharePercent: number;
      }
    | undefined;
}

/** The subject may rank outside the listed cards, so its card is appended last. */
function toWhaleCards(
  rows: readonly WhaleRow[],
  whaleAddress: string | null,
  subject: WhaleSubjectRank | null,
): WhaleCards {
  const listed = rows.slice(0, WHALE_LIMIT);
  if (whaleAddress === null) {
    return { whales: listed, subjectAddress: undefined, subjectMeta: undefined };
  }

  const subjectAddress = whaleAddress.toLowerCase();
  const subjectRow = rows.find((whale) => whale.address === subjectAddress);
  const subjectMeta: WhaleCards["subjectMeta"] =
    subject === null
      ? undefined
      : {
          rank: subject.rank,
          total: subject.walletCount,
          side: subject.side,
          sharePercent: subject.sharePct,
        };

  return {
    whales:
      subjectRow === undefined || listed.includes(subjectRow) ? listed : [...listed, subjectRow],
    subjectAddress,
    subjectMeta,
  };
}

export function CoinContextPanel({ id }: PanelComponentProps): JSX.Element {
  // Verbatim: the route id is the query key and the lookup key, so `kPEPE` and
  // `xyz:GOLD` must not be case-folded or stripped on the way to the API.
  const coin = id.trim();
  const { address } = useParams<{ address: string }>();
  const whaleAddress = address === undefined || address === "" ? null : address;

  const { asset, markPx, prevDayPx } = useCoinAsset(coin);
  const liveMid = useMidPrice(resolveMidKey(asset)) ?? null;
  const change24h = deriveChange24h(liveMid, prevDayPx);
  // The live mid is the valuation the header shows; the meta mark is frozen for the session.
  const liveMark = liveMid ?? markPx;
  const view = useWhaleCoinSummary({
    coin,
    address: whaleAddress ?? undefined,
    markPx: liveMark,
  });
  const openInterestUnits = toNumber(asset?.openInterest);
  // Hyperliquid reports open interest in coin units; USD = units × mark.
  const openInterestUsd =
    openInterestUnits === null || liveMark === null ? null : openInterestUnits * liveMark;
  const { rows, data: marketData, isLoading, isError, refetch } = useCoinMarket(coin);
  const whaleBreakdown = useMemo(() => toWhaleRows(rows), [rows]);
  const { data: clearinghouse } = useWhaleClearinghouseState(whaleAddress ?? undefined);
  // The whale's own row, not the crowd page: the subject may sit outside the
  // fetched ladder, and the dialog still pins its liquidation.
  const subjectPosition = clearinghouse?.assetPositions.find(
    ({ position }) => position.coin.toUpperCase() === coin.toUpperCase(),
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
  const crowdState: AsyncState<readonly WhalePosition[]> =
    subjectPosition === undefined
      ? toAsyncState<readonly WhalePosition[]>({
          enabled: coin !== "",
          isPending: isLoading || view.isLoading,
          isError,
          data: marketData === undefined ? undefined : rows,
          isEmpty: (positions) => positions.length === 0,
          emptyReason: "first-use",
        })
      : { status: "ready", data: rows, stale: false };

  const whaleCards = toWhaleCards(whaleBreakdown, whaleAddress, view.subject);
  const anchor = trackedInterestAnchor(
    view.race.long.notionalUsd,
    view.race.short.notionalUsd,
    openInterestUsd,
  );

  return (
    <Region
      state={crowdState}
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
                markPx={markPx}
                view={view}
                address={whaleAddress ?? undefined}
                subjectPosition={subjectPosition}
              />
            </Suspense>
          </header>
          <MarketStats asset={asset} openInterestUsd={openInterestUsd} />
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
