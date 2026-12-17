import type { JSX, ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { formatPrice, formatSignedPercent } from "@/core/utils/formatters";

import { raceHeaderLabels } from "../lib/chart-lines";
import type { WhaleRace } from "../lib/whale-race";

const MUTED_CLASS = "type-data tabular-nums text-muted-foreground";
const SUBLINE_CLASS = "type-label tabular-nums text-muted-foreground";

interface WhaleRaceHeaderProps {
  coin: string;
  price: number | null;
  change24h: number | null;
  race: WhaleRace;
  shownCards: number;
  sparkline: ReactNode;
}

function deltaTone(percent: number): string {
  if (Math.abs(percent) < 0.005) return "text-muted-foreground";
  if (percent > 0) return "text-gain";
  return "text-loss";
}

function usablePrice(price: number | null): number | null {
  if (price === null || !Number.isFinite(price) || price <= 0) return null;
  return price;
}

function usableChange(change24h: number | null): number | null {
  if (change24h === null || !Number.isFinite(change24h)) return null;
  return change24h;
}

function PriceSkeleton(): JSX.Element {
  return (
    <>
      <Skeleton className="h-[1.15em] w-28 type-heading" />
      <Skeleton className="h-[1.35em] w-12 shrink-0 type-data" />
    </>
  );
}

function PriceValue({
  price,
  change24h,
}: {
  price: number;
  change24h: number | null;
}): JSX.Element {
  return (
    <>
      <span className="min-w-0 whitespace-nowrap type-heading leading-none font-semibold tabular-nums">
        {formatPrice(price)}
      </span>
      {change24h !== null && (
        <span
          className={`shrink-0 whitespace-nowrap type-data tabular-nums ${deltaTone(change24h)}`}
        >
          {formatSignedPercent(change24h)}
        </span>
      )}
    </>
  );
}

function PriceRow({
  price,
  change24h,
}: {
  price: number | null;
  change24h: number | null;
}): JSX.Element {
  const livePrice = usablePrice(price);
  const liveChange = usableChange(change24h);

  return (
    <div
      className="flex items-baseline justify-between gap-inline"
      aria-busy={livePrice === null ? true : undefined}
    >
      {livePrice === null ? (
        <PriceSkeleton />
      ) : (
        <PriceValue price={livePrice} change24h={liveChange} />
      )}
    </div>
  );
}

export function WhaleRaceHeader({
  coin,
  price,
  change24h,
  race,
  shownCards,
  sparkline,
}: WhaleRaceHeaderProps): JSX.Element {
  const labels = raceHeaderLabels(race, shownCards);

  return (
    <div className="flex flex-col gap-inline">
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-inline">
          <h2 className="type-title leading-none font-semibold">{coin.toUpperCase()}</h2>
          <span className="whitespace-nowrap type-data tabular-nums text-muted-foreground">
            {labels.whales}
          </span>
        </div>
        <PriceRow price={price} change24h={change24h} />
      </div>

      {sparkline}

      <div className="flex items-baseline justify-between gap-inline">
        <span className="truncate type-label tabular-nums text-muted-foreground">
          {labels.split}
        </span>
        <span className="shrink-0 whitespace-nowrap type-label tabular-nums text-muted-foreground">
          {labels.positions}
        </span>
      </div>

      {(labels.more !== null || labels.coverage !== null) && (
        <div className="flex items-baseline justify-between gap-inline">
          {labels.more !== null && <span className={MUTED_CLASS}>{labels.more}</span>}
          {labels.coverage !== null && (
            <span className={`${SUBLINE_CLASS} text-right`}>{labels.coverage}</span>
          )}
        </div>
      )}
    </div>
  );
}
