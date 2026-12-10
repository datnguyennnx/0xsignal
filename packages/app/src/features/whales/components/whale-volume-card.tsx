import type { JSX } from "react";

import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { formatCompactUsd, truncateAddress } from "@/core/utils/formatters";

import type { WhaleSubjectMeta } from "../lib/whale-labels";
import { subjectCaption } from "../lib/whale-labels";

const SIDE_TONE = {
  long: "var(--market-up)",
  short: "var(--market-down)",
} as const;

const SUBJECT_CAPTION_CLASS = "truncate type-label text-muted-foreground tabular-nums";
const ROW_GRID_CLASS =
  "grid grid-cols-[3.25rem_minmax(0,1fr)_clamp(4rem,5vw,6rem)] items-center gap-inline";
const CARD_CLASS = "flex flex-col gap-1 p-2 [--r-inner:var(--radius-control)] rounded-(--r-inner)";

interface WhaleVolumeCardProps {
  whales: readonly {
    address: string;
    side: "long" | "short";
    notional: number;
  }[];
  subjectAddress?: string | undefined;
  subjectMeta?: WhaleSubjectMeta | undefined;
}

export function WhaleVolumeCard({
  whales,
  subjectAddress,
  subjectMeta,
}: WhaleVolumeCardProps): JSX.Element | null {
  // A list item with no rows takes no slot; its section drops the heading too.
  if (whales.length === 0) return null;

  const subject = subjectAddress?.toLowerCase();

  return (
    <ul aria-label="Whales by tracked notional" className="flex flex-col gap-inline">
      {whales.map((whale) => {
        const meta = subject !== undefined && whale.address === subject ? subjectMeta : undefined;

        return (
          <li
            key={whale.address}
            {...surfaceAttrs({ role: "control" })}
            data-state={meta === undefined ? undefined : "active"}
            className={CARD_CLASS}
          >
            <div className={ROW_GRID_CLASS}>
              <span
                className="type-label font-medium uppercase tracking-(--tracking-label)"
                style={{ color: SIDE_TONE[whale.side] }}
              >
                {whale.side}
              </span>
              <span
                className="truncate type-data tabular-nums text-muted-foreground"
                title={whale.address}
              >
                {truncateAddress(whale.address)}
              </span>
              <span className="text-right type-data font-medium tabular-nums whitespace-nowrap">
                {formatCompactUsd(whale.notional)}
              </span>
            </div>
            {meta !== undefined && <p className={SUBJECT_CAPTION_CLASS}>{subjectCaption(meta)}</p>}
          </li>
        );
      })}
    </ul>
  );
}
