import { useState, type JSX } from "react";
import type { ChartDataPoint } from "@0xsignal/shared";

import { Region } from "@/components/region";
import { Skeleton } from "@/components/ui/skeleton";
import { preloadChartChunk } from "@/features/chart/lib/preload-chart";
import { useCandleHistory } from "@/features/trade/hooks/use-candle-history";

import { resolveHeaderPrice, type WhaleCoinView } from "../lib/coin-models";
import { CoinPriceDialog, type SubjectPosition } from "./coin-price-dialog";
import CoinPriceSparkline from "./coin-price-sparkline";
import { WhaleRaceHeader } from "./whale-race-header";

const SPARKLINE_CANDLES = 48;
const SPARKLINE_STALE_MS = 30_000;
const SPARKLINE_REFETCH_MS = 60_000;
const BUTTON_CLASS = "block w-full cursor-pointer rounded-control focus-ring";
const EMPTY_CANDLES: ChartDataPoint[] = [];

function preloadCoinChart(): void {
  void preloadChartChunk();
}

interface CoinPriceChartProps {
  coin: string;
  liveMid: number | null;
  liveMarkPx?: number | null;
  change24h: number | null;
  view: WhaleCoinView;
  address: string | undefined;
  subjectPosition: SubjectPosition | undefined;
}

function CoinPriceChartContent({
  coin,
  liveMid,
  liveMarkPx = null,
  change24h,
  view,
  address,
  subjectPosition,
}: CoinPriceChartProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const { data, state, refetch } = useCandleHistory(coin, "1h", SPARKLINE_CANDLES, true, {
    staleTime: SPARKLINE_STALE_MS,
    refetchInterval: SPARKLINE_REFETCH_MS,
  });
  const history = data ?? EMPTY_CANDLES;
  const price = resolveHeaderPrice(liveMid, liveMarkPx);
  const displayedChange = price === null ? null : change24h;

  return (
    <div className="flex flex-col gap-inline">
      <WhaleRaceHeader
        coin={coin}
        price={price}
        change24h={displayedChange}
        race={view.race}
        shownCards={view.cards.length}
        sparkline={
          <Region
            state={state}
            label={`${coin} price history`}
            className="min-h-(--sparkline-h)"
            skeleton={<Skeleton className="h-(--sparkline-h) w-full" />}
            empty={{
              title: `No ${coin} price history`,
              description: "No hourly candles for this range.",
            }}
            error={{
              title: "Price history unavailable",
              retry: () => {
                void refetch();
              },
            }}
          >
            {() => (
              <button
                type="button"
                aria-label={`Open ${coin} chart`}
                className={BUTTON_CLASS}
                // Pointer clicks must not focus the trigger, else the keyboard ring shows on click.
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                onMouseEnter={preloadCoinChart}
                onFocus={preloadCoinChart}
                onPointerDown={preloadCoinChart}
                onClick={() => {
                  setOpen(true);
                }}
              >
                <div className="w-full" style={{ height: "var(--sparkline-h)" }}>
                  <CoinPriceSparkline candles={history} liveClose={liveMid} />
                </div>
              </button>
            )}
          </Region>
        }
      />

      <CoinPriceDialog
        coin={coin}
        address={address}
        view={view}
        markPx={price}
        subjectPosition={subjectPosition}
        open={open}
        onOpenChange={setOpen}
      />
    </div>
  );
}

export function CoinPriceChart(props: CoinPriceChartProps): JSX.Element {
  return <CoinPriceChartContent key={props.coin} {...props} />;
}
