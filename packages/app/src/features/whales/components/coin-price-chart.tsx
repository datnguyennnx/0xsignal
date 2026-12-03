import { useState, type JSX } from "react";

import { Region } from "@/components/region";
import { useCandleHistory } from "@/features/trade/hooks/use-candle-history";

import { resolveHeaderPrice } from "../hooks/use-coin-asset";
import type { WhaleCoinView } from "../hooks/use-whale-coin-summary";
import { CoinPriceDialog, type SubjectPosition } from "./coin-price-dialog";
import CoinPriceSparkline from "./coin-price-sparkline";
import { WhaleRaceHeader } from "./whale-race-header";

const SPARKLINE_CANDLES = 48;
const BUTTON_CLASS =
  "block w-full cursor-pointer rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

interface CoinPriceChartProps {
  coin: string;
  liveMid: number | null;
  change24h: number | null;
  markPx: number | null;
  view: WhaleCoinView;
  address: string | undefined;
  subjectPosition: SubjectPosition | undefined;
}

export function CoinPriceChart({
  coin,
  liveMid,
  change24h,
  markPx,
  view,
  address,
  subjectPosition,
}: CoinPriceChartProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const { data, state, refetch } = useCandleHistory(coin, "1h", SPARKLINE_CANDLES);
  const candles = data ?? [];
  const lastClose = candles.at(-1)?.close ?? null;
  const price = resolveHeaderPrice(liveMid, lastClose, markPx);

  return (
    <div className="flex flex-col gap-inline">
      <WhaleRaceHeader
        coin={coin}
        price={price}
        change24h={change24h}
        race={view.race}
        shownCards={view.cards.length}
        sparkline={
          <Region
            state={state}
            label={`${coin} price history`}
            className="min-h-(--sparkline-h)"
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
            {(history) => (
              <button
                type="button"
                aria-label={`Open ${coin} chart`}
                className={BUTTON_CLASS}
                // Pointer clicks must not focus the trigger, else the keyboard ring shows on click.
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                onClick={() => {
                  setOpen(true);
                }}
              >
                <div className="w-full" style={{ height: "var(--sparkline-h)" }}>
                  <CoinPriceSparkline candles={history} />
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
        markPx={liveMid ?? view.markPx}
        subjectPosition={subjectPosition}
        open={open}
        onOpenChange={setOpen}
      />
    </div>
  );
}
