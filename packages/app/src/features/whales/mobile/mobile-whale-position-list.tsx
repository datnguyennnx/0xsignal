import { createContext, memo, useContext, type JSX } from "react";
import type { WhalePosition } from "@0xsignal/shared";
import { cn } from "cn";

import { Surface } from "@/components/surface/surface";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatCompactUsd,
  formatPrice,
  formatSignedPercent,
  formatSignedUsd,
  formatSize,
  truncateAddress,
} from "@/core/utils/formatters";
import { preloadRoute } from "@/lib/preload-routes";
import { toneClass } from "@/lib/state-classes";

import {
  areWhalePositionValuesEqual,
  formatEntryTime,
} from "../components/whale-positions-table-format";
import { whalePositionRowKey } from "../lib/coin-models";

const SKELETON_KEYS = ["whale-card-0", "whale-card-1", "whale-card-2", "whale-card-3"] as const;
const SKELETON_STAT_KEYS = [
  "whale-stat-0",
  "whale-stat-1",
  "whale-stat-2",
  "whale-stat-3",
  "whale-stat-4",
  "whale-stat-5",
] as const;

function MetaField({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: string | undefined;
}) {
  return (
    <div data-mobile-whale-stat className="flex min-w-0 items-baseline justify-between gap-2">
      <dt className="shrink-0 type-label font-medium text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0 text-right type-data font-medium tabular-nums", tone)}>{value}</dd>
    </div>
  );
}

interface MobileWhalePositionCardProps {
  position: WhalePosition;
  onSelectWallet: (address: string) => void;
  onOpenCoin: (coin: string) => void;
}

const WhaleRankContext = createContext(0);

function WhaleRankLabel(): JSX.Element {
  const rank = useContext(WhaleRankContext);
  return (
    <span className="ml-auto shrink-0 type-label tabular-nums text-muted-foreground">
      #{rank + 1}
    </span>
  );
}

function areMobileCardPropsEqual(
  prev: MobileWhalePositionCardProps,
  next: MobileWhalePositionCardProps,
): boolean {
  return areWhalePositionValuesEqual(prev.position, next.position);
}

const MobileWhalePositionCard = memo(function MobileWhalePositionCard({
  position,
  onSelectWallet,
  onOpenCoin,
}: MobileWhalePositionCardProps) {
  const isLong = position.side === "buy";
  const walletPath = `/whales/${position.userAddress}`;
  const markPrice =
    position.markPrice === undefined || position.markPrice === ""
      ? "—"
      : formatPrice(Number(position.markPrice));
  const liquidationPrice =
    position.liquidationPx === undefined || position.liquidationPx === ""
      ? "—"
      : formatPrice(Number(position.liquidationPx));

  return (
    <li data-mobile-whale-card data-coin={position.coin} className="relative">
      <Surface surfaceRole="card" as="article" className="flex flex-col gap-2 p-2">
        <header className="flex min-w-0 flex-col gap-0.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <Button
              type="button"
              variant="link"
              size="auto"
              aria-label={`Open ${position.coin} market panel`}
              onClick={() => {
                onOpenCoin(position.coin);
              }}
              className="relative z-10 hit-area min-w-0 shrink truncate type-control font-semibold"
            >
              {position.coin}
            </Button>
            <span
              className={cn(
                "shrink-0 rounded-chip px-1.5 py-0.5 type-label font-semibold uppercase tracking-(--tracking-label)",
                isLong ? "bg-trade-up/10 text-trade-up" : "bg-trade-down/10 text-trade-down",
              )}
            >
              {isLong ? "Long" : "Short"}
            </span>
            <WhaleRankLabel />
          </div>

          <p
            className="truncate font-mono type-label text-muted-foreground"
            title={position.userAddress}
          >
            {truncateAddress(position.userAddress)}
          </p>
        </header>

        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="type-title font-semibold tabular-nums">
              {formatCompactUsd(position.notionalUsd)}
            </p>
            <p className="truncate type-label tabular-nums text-muted-foreground">
              {formatSize(position.size)} {position.coin}
            </p>
          </div>
          <div className={cn("shrink-0 text-right", toneClass(position.unrealizedPnl))}>
            <p className="type-data font-semibold tabular-nums">
              {formatSignedUsd(position.unrealizedPnl)}
            </p>
            <p className="type-label tabular-nums">
              {formatSignedPercent(position.unrealizedPnlPct)}
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 pt-2">
          <MetaField label="Entry" value={formatPrice(Number(position.entryPx))} />
          <MetaField label="Mark" value={markPrice} />
          <MetaField label="Liq." value={liquidationPrice} />
          <MetaField
            label="Margin"
            value={position.marginUsd == null ? "—" : formatCompactUsd(position.marginUsd)}
          />
          <MetaField
            label="Mode"
            value={
              position.leverageType === "isolated"
                ? "Isolated"
                : position.leverageType === "cross"
                  ? "Cross"
                  : "—"
            }
          />
          <MetaField
            label="Funding"
            value={position.fundingFee == null ? "—" : formatSignedUsd(position.fundingFee)}
            tone={position.fundingFee == null ? undefined : toneClass(position.fundingFee)}
          />
          <div
            data-mobile-whale-stat
            className="col-span-2 flex min-w-0 items-baseline justify-between gap-2"
          >
            <dt className="shrink-0 type-label font-medium text-muted-foreground">Opened</dt>
            <dd data-mobile-whale-opened className="type-data font-medium tabular-nums">
              {formatEntryTime(position.entryTime)}
            </dd>
          </div>
        </dl>
      </Surface>

      <button
        type="button"
        aria-label={`Open ${position.coin} position for ${position.userAddress}`}
        onMouseEnter={() => {
          preloadRoute(walletPath);
        }}
        onFocus={() => {
          preloadRoute(walletPath);
        }}
        onClick={() => {
          onSelectWallet(position.userAddress);
        }}
        className="absolute inset-0 cursor-pointer rounded-panel bg-transparent p-0 focus-ring motion-safe:transition-colors motion-safe:duration-(--dur-fast) active:bg-(--state-hover-fill)"
      />
    </li>
  );
}, areMobileCardPropsEqual);

function MetaFieldSkeleton({ className }: { className?: string | undefined }) {
  return (
    <div className={cn("flex min-w-0 items-baseline justify-between gap-2", className)}>
      <Skeleton className="h-[1lh] w-10 type-label" />
      <Skeleton className="h-[1lh] w-14 type-data" />
    </div>
  );
}

export function MobileWhalePositionsSkeleton(): JSX.Element {
  return (
    <>
      <output aria-live="polite" aria-busy="true" className="sr-only">
        Loading whale positions
      </output>
      <div aria-hidden="true" className="flex flex-col gap-1.5">
        {SKELETON_KEYS.map((key) => (
          <Surface key={key} surfaceRole="card" as="article" className="flex flex-col gap-2 p-2">
            <header className="flex min-w-0 flex-col gap-0.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <Skeleton className="h-[1lh] w-16 type-control" />
                <Skeleton className="h-control-chip w-12 shrink-0 rounded-chip" />
                <Skeleton className="ml-auto h-[1lh] w-6 shrink-0 type-label" />
              </div>
              <Skeleton className="h-[1lh] w-28 font-mono type-label" />
            </header>
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0 flex-1">
                <Skeleton className="h-[1lh] w-24 type-title" />
                <Skeleton className="h-[1lh] w-20 type-label" />
              </div>
              <div className="flex shrink-0 flex-col items-end">
                <Skeleton className="h-[1lh] w-20 type-data" />
                <Skeleton className="h-[1lh] w-12 type-label" />
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 pt-2">
              {SKELETON_STAT_KEYS.map((field) => (
                <MetaFieldSkeleton key={field} />
              ))}
              <MetaFieldSkeleton className="col-span-2" />
            </dl>
          </Surface>
        ))}
      </div>
    </>
  );
}

interface MobileWhalePositionListProps {
  rows: readonly WhalePosition[];
  onSelectWallet: (address: string) => void;
  onOpenCoin: (coin: string) => void;
}

export function MobileWhalePositionList({
  rows,
  onSelectWallet,
  onOpenCoin,
}: MobileWhalePositionListProps): JSX.Element {
  return (
    <ul aria-label="Whale positions" className="flex flex-col gap-1.5">
      {rows.map((position, index) => (
        <WhaleRankContext.Provider key={whalePositionRowKey(position)} value={index}>
          <MobileWhalePositionCard
            position={position}
            onSelectWallet={onSelectWallet}
            onOpenCoin={onOpenCoin}
          />
        </WhaleRankContext.Provider>
      ))}
    </ul>
  );
}
