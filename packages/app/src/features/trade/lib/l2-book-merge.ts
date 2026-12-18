import { cast, type DecimalString } from "@0xsignal/sdk-hyperliquid";
import type { BookFrame as SdkBookFrame, BookLevel } from "@0xsignal/sdk-hyperliquid/subscription";
import { isRecord } from "@/core/utils/identity";
import { decodeBookFrame, readWireBookFrame, readWireTime } from "./hl-wire";

export interface BookFrame {
  readonly levels: [unknown[], unknown[]];
  readonly time: number;
}

export type BookLegFrame = SdkBookFrame & { readonly fast: boolean | undefined };

const decimal = (value: string): DecimalString => cast<DecimalString>(value, "level");

const readLevels = (side: readonly unknown[]): BookLevel[] | null => {
  const levels: BookLevel[] = [];
  for (const entry of side) {
    if (!isRecord(entry)) return null;
    const px = entry["px"];
    const sz = entry["sz"];
    const n = entry["n"];
    if (typeof px !== "string" || typeof sz !== "string" || typeof n !== "number") return null;
    levels.push({ px: decimal(px), sz: decimal(sz), n });
  }
  return levels;
};

const coinOf = (event: unknown): string => {
  if (!isRecord(event)) return "";
  if (typeof event.coin === "string") return event.coin;
  const nested = event.data;
  return isRecord(nested) && typeof nested.coin === "string" ? nested.coin : "";
};

export const readBookSnapshot = (event: unknown): BookFrame | null => {
  const frame = decodeBookFrame(event);
  if (frame === null) return null;
  return { levels: frame.levels, time: frame.time };
};

export const readBookLeg = (event: unknown): BookLegFrame | null => {
  const source = readWireBookFrame(event);
  if (source === null) return null;
  const bids = readLevels(source.levels[0]);
  const asks = readLevels(source.levels[1]);
  if (bids === null || asks === null) return null;
  return {
    coin: coinOf(event),
    time: readWireTime(source.time) ?? Date.now(),
    fast: typeof source.fast === "boolean" ? source.fast : undefined,
    levels: [bids, asks],
  };
};
