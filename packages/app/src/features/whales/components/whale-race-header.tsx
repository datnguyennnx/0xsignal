import type { JSX, ReactNode } from "react";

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
  return percent > 0 ? "text-gain" : "text-loss";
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
  const delta = change24h === null ? null : formatSignedPercent(change24h);

  return (
    <div className="flex flex-col gap-inline">
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-inline">
          <h2 className="type-title leading-none font-semibold">{coin.toUpperCase()}</h2>
          <span className="whitespace-nowrap type-data tabular-nums text-muted-foreground">
            {labels.whales}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-inline">
          <span className="min-w-0 whitespace-nowrap type-heading leading-none font-semibold tabular-nums">
            {price === null ? "—" : formatPrice(price)}
          </span>
          {delta !== null && change24h !== null && (
            <span
              className={`shrink-0 whitespace-nowrap type-data tabular-nums ${deltaTone(change24h)}`}
            >
              {delta}
            </span>
          )}
        </div>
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
