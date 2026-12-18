import { Layer } from "effect";
import { CalendarSources, makeCalendarSourceProvider } from "./calendar-source";
import { blsProviderConfig } from "./bls/provider";
import { beaProviderConfig } from "./bea/provider";
import { federalReserveProviderConfig } from "./federal-reserve/provider";
import { forexFactoryProviderConfig } from "./forexfactory/provider";
import { secEdgarProviderConfig } from "./sec-edgar/provider";

export const CalendarSourcesLayer = Layer.succeed(CalendarSources, [
  makeCalendarSourceProvider(blsProviderConfig),
  makeCalendarSourceProvider(beaProviderConfig),
  makeCalendarSourceProvider(federalReserveProviderConfig),
  makeCalendarSourceProvider(forexFactoryProviderConfig),
  makeCalendarSourceProvider(secEdgarProviderConfig),
]);
