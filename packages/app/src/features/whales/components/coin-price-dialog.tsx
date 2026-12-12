import { lazy, Suspense, useMemo, useState, type JSX } from "react";
import type { ClearinghouseState, WhaleLiquidationSide } from "@0xsignal/shared";
import { XIcon } from "lucide-react";

import { MobileSheet } from "@/components/ui/sheet";
import { Surface } from "@/components/surface/surface";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormFactor } from "@/lib/form-factor";

import { parsePx, type WhaleCoinView } from "../lib/coin-models";
import { useWhaleCoinMarkers } from "../hooks/use-whale-coin-markers";
import { buildWhaleChartLines, type SubjectPin } from "../lib/chart-lines";
import { WhaleCoinHistory } from "./whale-coin-history";
import { WhaleCoinSplit } from "./whale-coin-split";
import { WhaleLiquidationCascade } from "./whale-liquidation-cascade";

const TradingChart = lazy(() =>
  import("@/features/chart/components/trading-chart").then((m) => ({ default: m.TradingChart })),
);

const NO_ADDRESS_PROMPT = "Open from a whale profile to inspect orders and fills";

/** The whale's own row from their clearinghouse state, not from the crowd page. */
export type SubjectPosition = ClearinghouseState["assetPositions"][number]["position"];

interface CoinPriceDialogProps {
  coin: string;
  address: string | undefined;
  view: WhaleCoinView;
  markPx: number | null;
  subjectPosition: SubjectPosition | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function positionSide(position: SubjectPosition): WhaleLiquidationSide | null {
  const size = Number(position.szi);
  if (!Number.isFinite(size) || size === 0) return null;
  return size > 0 ? "long" : "short";
}

/** The clearinghouse row outranks the ladder page: the subject may sit outside the fetched levels. */
function toSubjectPin(
  ladderSubject: WhaleCoinView["ladder"]["subject"],
  subjectPosition: SubjectPosition | undefined,
  address: string | undefined,
): SubjectPin | null {
  if (subjectPosition !== undefined) {
    const side = positionSide(subjectPosition);
    const price = parsePx(subjectPosition.liquidationPx ?? undefined);
    if (side !== null && price !== null) {
      const notional = Number(subjectPosition.positionValue);
      return {
        side,
        price,
        ...(Number.isFinite(notional) && notional > 0 ? { notionalUsd: notional } : {}),
        ...(address === undefined || address === "" ? {} : { address }),
      };
    }
  }

  if (ladderSubject === null) return null;
  return {
    side: ladderSubject.side,
    price: ladderSubject.price,
    notionalUsd: ladderSubject.notionalUsd,
    ...(ladderSubject.wallets[0] === undefined ? {} : { address: ladderSubject.wallets[0] }),
  };
}

interface CoinPriceDialogBodyProps extends Omit<CoinPriceDialogProps, "open" | "onOpenChange"> {
  layout: "split" | "stack";
}

function CoinPriceDialogBody({
  coin,
  address,
  view,
  markPx,
  subjectPosition,
  layout,
}: CoinPriceDialogBodyProps): JSX.Element {
  // The chart's own header owns the interval; the prop is required, so it needs a local mirror.
  const [interval, setChartInterval] = useState("1h");
  const markers = useWhaleCoinMarkers(address, coin, interval);
  const subject = useMemo(
    () => toSubjectPin(view.ladder.subject, subjectPosition, address),
    [view.ladder.subject, subjectPosition, address],
  );
  const currentSide = subjectPosition === undefined ? null : positionSide(subjectPosition);

  const priceLines = useMemo(
    () =>
      markPx === null ? undefined : buildWhaleChartLines({ ladder: view.ladder, markPx, subject }),
    [markPx, view.ladder, subject],
  );

  const chart = (
    <Suspense fallback={<Skeleton className="h-full min-h-0 w-full" />}>
      {/* The dialog outlives a coin switch, so the chart is keyed to the symbol. */}
      <TradingChart
        key={coin}
        symbol={coin}
        interval={interval}
        onIntervalChange={setChartInterval}
        priceLines={priceLines}
        markers={markers}
      />
    </Suspense>
  );

  const history = (
    <div className="flex min-h-0 flex-1 flex-col gap-panel">
      <WhaleLiquidationCascade
        atRisk={view.atRisk}
        markPx={markPx}
        subject={subject}
        subjectAddress={address}
      />
      {address === undefined ? (
        <p className="type-data text-muted-foreground">{NO_ADDRESS_PROMPT}</p>
      ) : (
        <WhaleCoinHistory coin={coin} readOnlyAddress={address} currentSide={currentSide} />
      )}
    </div>
  );

  if (layout === "stack") {
    return (
      <div className="flex flex-col gap-panel">
        <div className="h-[clamp(18rem,45dvh,26rem)] shrink-0">{chart}</div>
        <section aria-label={`${coin} orders and fills`} className="flex flex-col">
          {history}
        </section>
      </div>
    );
  }

  return <WhaleCoinSplit coin={coin} chart={chart} history={history} />;
}

function CoinPriceSheet({
  coin,
  address,
  view,
  markPx,
  subjectPosition,
  open,
  onOpenChange,
}: CoinPriceDialogProps): JSX.Element {
  return (
    <MobileSheet
      open={open}
      onOpenChange={onOpenChange}
      detent="full"
      title={`${coin} chart and order history`}
    >
      <CoinPriceDialogBody
        coin={coin}
        address={address}
        view={view}
        markPx={markPx}
        subjectPosition={subjectPosition}
        layout="stack"
      />
    </MobileSheet>
  );
}

export function CoinPriceDialog({
  coin,
  address,
  view,
  markPx,
  subjectPosition,
  open,
  onOpenChange,
}: CoinPriceDialogProps): JSX.Element {
  const isExpanded = useFormFactor() === "expanded";

  if (!isExpanded) {
    return (
      <CoinPriceSheet
        coin={coin}
        address={address}
        view={view}
        markPx={markPx}
        subjectPosition={subjectPosition}
        open={open}
        onOpenChange={onOpenChange}
      />
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        layout="workspace"
        showCloseButton={false}
        aria-label={`${coin} chart and order history`}
      >
        <Surface
          surfaceRole="well"
          className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-(--r-inner) [--r-outer:var(--radius-overlay)] [--inset:0px] [--r-inner:max(calc(var(--r-outer)_-_var(--inset)),0px)] [--well-fill:var(--surface-base)]"
        >
          <div className="flex shrink-0 items-center justify-between gap-inline border-b border-(--border-subtle) px-panel py-2">
            <DialogTitle className="type-label font-medium text-muted-foreground">
              {coin} chart and order history
            </DialogTitle>
            <DialogClose
              render={<Button variant="dismiss" size="icon" aria-label={`Close ${coin} chart`} />}
            >
              <XIcon />
            </DialogClose>
          </div>
          <CoinPriceDialogBody
            coin={coin}
            address={address}
            view={view}
            markPx={markPx}
            subjectPosition={subjectPosition}
            layout="split"
          />
        </Surface>
      </DialogContent>
    </Dialog>
  );
}
