import { RAW_PRICE_NSIG_FIGS, formatPriceWithNSigFigs } from "@/core/utils/formatters";

export function formatChartPrice(price: number, nSigFigs: number = RAW_PRICE_NSIG_FIGS): string {
  return formatPriceWithNSigFigs(price, nSigFigs);
}
