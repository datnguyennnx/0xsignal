import { Context, Data, Effect } from "effect";
import type { CalendarQuery, CalendarSource, EconomicEvent } from "@0xsignal/shared";
import { CalendarRepo } from "./repo";
import { CalendarSources } from "./sources";

export class CalendarServiceError extends Data.TaggedError("CalendarServiceError")<{
  readonly message: string;
  readonly cause?: unknown;
}> {}

interface CalendarServicePort {
  readonly ingest: () => Effect.Effect<
    { readonly inserted: number; readonly sources: readonly CalendarSource[] },
    CalendarServiceError
  >;
  readonly query: (
    q: CalendarQuery,
  ) => Effect.Effect<readonly EconomicEvent[], CalendarServiceError>;
  readonly upcoming: (
    hours: number,
  ) => Effect.Effect<readonly EconomicEvent[], CalendarServiceError>;
}

export class CalendarService extends Context.Service<CalendarService, CalendarServicePort>()(
  "CalendarService",
) {}

const mapRepoError =
  (message: string) =>
  (cause: unknown): CalendarServiceError =>
    new CalendarServiceError({ message, cause });

const NO_EVENTS: readonly EconomicEvent[] = [];

export const makeCalendarService = () =>
  Effect.gen(function* () {
    const repo = yield* CalendarRepo;
    const providers = yield* CalendarSources;

    return CalendarService.of({
      ingest: () =>
        Effect.gen(function* () {
          const results = yield* Effect.forEach(
            providers,
            (provider) =>
              provider.fetchEvents().pipe(
                Effect.map((events) => ({
                  source: provider.source,
                  events,
                  succeeded: true as const,
                })),
                Effect.catch((error) =>
                  Effect.logWarning(
                    `[calendar] source ${provider.source} failed: ${error.message}`,
                  ).pipe(
                    Effect.as({
                      source: provider.source,
                      events: NO_EVENTS,
                      succeeded: false as const,
                    }),
                  ),
                ),
              ),
            { concurrency: "unbounded" },
          );

          const events: EconomicEvent[] = [];
          const sources: CalendarSource[] = [];
          for (const result of results) {
            if (!result.succeeded) continue;
            sources.push(result.source);
            for (const event of result.events) events.push(event);
          }

          const inserted = yield* repo
            .upsertMany(events)
            .pipe(Effect.mapError(mapRepoError("Failed to persist calendar events")));

          return { inserted, sources };
        }),

      query: (q: CalendarQuery) =>
        repo.query(q).pipe(Effect.mapError(mapRepoError("Failed to query calendar events"))),

      upcoming: (hours: number) =>
        repo
          .upcoming(hours)
          .pipe(Effect.mapError(mapRepoError("Failed to load upcoming calendar events"))),
    });
  });
