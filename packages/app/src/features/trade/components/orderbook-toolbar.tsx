import { memo } from "react";
import { parseSymbol } from "@0xsignal/shared";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { QUOTE_ASSET } from "@/core/utils/hyperliquid";
import {
  areOrderbookToolbarPropsEqual,
  type OrderbookToolbarProps,
} from "./orderbook-toolbar-logic";

export const OrderbookToolbar = memo(
  ({
    symbol,
    pairFocus,
    onPairFocusChange,
    currentNSigFigs,
    onNSigFigsChange,
    scalingOptions,
  }: OrderbookToolbarProps) => {
    const parsed = parseSymbol(symbol);
    const base = parsed.coin.toUpperCase();
    const quote = parsed.kind === "spot" ? (parsed.quote ?? QUOTE_ASSET) : QUOTE_ASSET;
    const coinOptions = [
      { value: "base", label: base },
      { value: "quote", label: quote },
    ];

    return (
      <div className="flex w-full min-w-0 flex-nowrap items-center justify-between gap-inline">
        <NativeSelect
          aria-label="Coin"
          value={pairFocus}
          onChange={(e) => {
            onPairFocusChange(e.target.value);
          }}
          wrapperClassName="min-w-0 max-w-[clamp(6rem,8vw,10rem)]"
          className="font-semibold"
        >
          {coinOptions.map((opt) => (
            <NativeSelectOption key={opt.value} value={opt.value}>
              {opt.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Price precision"
          value={String(currentNSigFigs ?? 0)}
          onChange={(e) => {
            onNSigFigsChange(Number(e.target.value));
          }}
          wrapperClassName="min-w-0"
        >
          {scalingOptions.map((opt) => (
            <NativeSelectOption key={opt.value} value={opt.value.toString()}>
              {opt.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
    );
  },
  areOrderbookToolbarPropsEqual,
);

OrderbookToolbar.displayName = "OrderbookToolbar";
