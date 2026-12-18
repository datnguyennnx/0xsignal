import type { CalendarSourceProviderSpec } from "../calendar-source";
import { BEA_SOURCE_URL, parse } from "./parse";

export const beaProviderConfig: CalendarSourceProviderSpec = {
  source: "bea",
  url: BEA_SOURCE_URL,
  parse,
};
