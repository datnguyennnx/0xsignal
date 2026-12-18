import type { CalendarSourceProviderSpec } from "../calendar-source";
import { SEC_EDGAR_SEARCH_URL, SEC_EDGAR_USER_AGENT, parse } from "./parse";

export const secEdgarProviderConfig: CalendarSourceProviderSpec = {
  source: "sec-edgar",
  url: SEC_EDGAR_SEARCH_URL,
  headers: { "user-agent": SEC_EDGAR_USER_AGENT },
  parse,
};
