import type { CalendarSourceProviderSpec } from "../calendar-source";
import { FED_SOURCE_URL, parse } from "./parse";

export const federalReserveProviderConfig: CalendarSourceProviderSpec = {
  source: "federal-reserve",
  url: FED_SOURCE_URL,
  parse,
};
