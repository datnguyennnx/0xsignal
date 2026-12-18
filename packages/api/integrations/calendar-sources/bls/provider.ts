import type { CalendarSourceProviderSpec } from "../calendar-source";
import { BLS_SOURCE_URL, parse } from "./parse";

export const blsProviderConfig: CalendarSourceProviderSpec = {
  source: "bls",
  url: BLS_SOURCE_URL,
  parse,
};
