import type { CalendarSourceProviderSpec } from "../calendar-source";
import { FOREXFACTORY_FEED_URL, parse } from "./parse";

export const forexFactoryProviderConfig: CalendarSourceProviderSpec = {
  source: "forexfactory",
  url: FOREXFACTORY_FEED_URL,
  parse,
};
