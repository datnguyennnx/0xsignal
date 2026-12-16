import type { JSX } from "react";

import { buildCascadeRows, type SubjectPin } from "../lib/chart-lines";
import type { AtRiskLine } from "../lib/liquidation-ladder";

const SIDE_TONE = {
  long: "text-trade-up",
  short: "text-trade-down",
} as const;

const ROW_CLASS =
  "grid grid-cols-[var(--ctl-xl)_minmax(0,1fr)_auto] items-baseline gap-x-inline gap-y-0.5 border-b border-border/40 px-1 py-1.5 last:border-0";

interface WhaleLiquidationCascadeProps {
  atRisk: readonly AtRiskLine[];
  markPx: number | null;
  subject: SubjectPin | null;
  subjectAddress: string | undefined;
}

export function WhaleLiquidationCascade({
  atRisk,
  markPx,
  subject,
  subjectAddress,
}: WhaleLiquidationCascadeProps): JSX.Element {
  const rows = buildCascadeRows({ atRisk, markPx, subject, subjectAddress });

  return (
    <section aria-label="Liquidation cascade" className="flex shrink-0 flex-col gap-inline">
      <div className="flex items-baseline justify-between gap-inline">
        <h3 className="type-label font-normal text-muted-foreground">Cascade</h3>
        <span className="type-label tabular-nums text-muted-foreground">
          {rows.length === 1 ? "1 level shown" : `${rows.length} levels shown`}
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="type-label text-muted-foreground">No liquidation levels near the mark.</p>
      ) : (
        <ol className="flex max-h-56 flex-col overflow-y-auto">
          {rows.map((row) => (
            <li
              key={row.id}
              className={`${ROW_CLASS} ${row.isSubject ? "bg-(--control-active-bg)" : ""}`}
            >
              <span className={`type-label font-medium uppercase ${SIDE_TONE[row.side]}`}>
                {row.side}
              </span>
              <span
                className="min-w-0 truncate type-data text-muted-foreground"
                title={row.address}
              >
                {row.walletLabel}
              </span>
              <span className="text-right type-data tabular-nums whitespace-nowrap">
                {row.distanceLabel}
              </span>
              <span className="col-start-2 type-label tabular-nums text-muted-foreground">
                liq {row.liquidationLabel} · {row.notionalLabel}
              </span>
              <span className="col-start-3 text-right type-label tabular-nums text-muted-foreground">
                {row.cumulativeLabel} shown
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
