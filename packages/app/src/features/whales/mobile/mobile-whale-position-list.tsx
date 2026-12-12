import { memo, type JSX } from "react";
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
  areWhaleRowPropsEqual,
  formatEntryTime,
  type WhalePositionRowProps,
} from "../components/whale-positions-table-format";
import { whalePositionRowKey } from "../lib/coin-models";

const SKELETON_KEYS = ["whale-card-0", "whale-card-1", "whale-card-2", "whale-card-3"] as const;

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
    <div data-mobile-whale-stat className="flex min-w-0 flex-col gap-0.5">
      <dt className="type-label font-medium text-muted-foreground">{label}</dt>
      <dd className={cn("type-data font-medium tabular-nums", tone)}>{value}</dd>
    </div>
  );
}

const MobileWhalePositionCard = memo(function MobileWhalePositionCard({
  position,
  index,
  onSelectWallet,
  onOpenCoin,
}: WhalePositionRowProps) {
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
      <Surface surfaceRole="card" as="article" className="flex flex-col gap-3 p-3">
        <div className="flex min-w-0 flex-col gap-1">
          <header className="flex min-w-0 items-center gap-2">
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
                isLong ? "bg-gain/10 text-gain" : "bg-loss/10 text-loss",
              )}
            >
              {isLong ? "Long" : "Short"}
            </span>
            <span className="ml-auto shrink-0 type-label tabular-nums text-muted-foreground">
              #{index + 1}
            </span>
          </header>

          <p
            className="truncate font-mono type-label text-muted-foreground"
            title={position.userAddress}
          >
            {truncateAddress(position.userAddress)}
          </p>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="type-label text-muted-foreground">Position</p>
            <p className="type-title font-semibold tabular-nums">
              {formatCompactUsd(position.notionalUsd)}
            </p>
            <p className="type-label tabular-nums text-muted-foreground">
              {formatSize(position.size)} {position.coin}
            </p>
          </div>
          <div className={cn("shrink-0 text-right", toneClass(position.unrealizedPnl))}>
            <p className="type-label text-muted-foreground">PNL</p>
            <p className="type-data font-semibold tabular-nums">
              {formatSignedUsd(position.unrealizedPnl)}
            </p>
            <p className="type-label tabular-nums">
              {formatSignedPercent(position.unrealizedPnlPct)}
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border/40 pt-3">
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
          <div className="col-span-2 flex min-w-0 items-center justify-between gap-3 border-t border-border/40 pt-2">
            <dt className="type-label font-medium text-muted-foreground">Opened</dt>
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
}, areWhaleRowPropsEqual);

export function MobileWhalePositionsSkeleton(): JSX.Element {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2">
      {SKELETON_KEYS.map((key) => (
        <Surface key={key} surfaceRole="card" className="flex flex-col gap-3 p-3">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-12" />
          </div>
          <Skeleton className="h-3 w-32" />
          <div className="flex items-end justify-between gap-3">
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-8 w-20" />
          </div>
          <div className="grid grid-cols-2 gap-3 border-t border-border/40 pt-3">
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-7 w-full" />
          </div>
          <Skeleton className="h-4 w-full" />
        </Surface>
      ))}
    </div>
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
    <ul aria-label="Whale positions" className="flex flex-col gap-2">
      {rows.map((position, index) => (
        <MobileWhalePositionCard
          key={whalePositionRowKey(position)}
          position={position}
          index={index}
          onSelectWallet={onSelectWallet}
          onOpenCoin={onOpenCoin}
        />
      ))}
    </ul>
  );
}
