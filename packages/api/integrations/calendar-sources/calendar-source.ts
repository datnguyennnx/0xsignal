import { Clock, Effect } from "effect";
import { FetchHttpClient, HttpClient, HttpClientError, HttpClientRequest } from "effect/http";
import type { CalendarSource, EconomicEvent } from "@0xsignal/shared";
import {
  CalendarSourceError,
  CalendarSources,
  type CalendarSourceProvider,
} from "../../modules/calendar";

export { CalendarSources, type CalendarSourceProvider };

export interface CalendarSourceProviderSpec {
  readonly source: CalendarSource;
  readonly url: string;
  readonly headers?: Record<string, string>;
  readonly parse: (body: string, options: { readonly now: number }) => readonly EconomicEvent[];
}

const fetchText = (
  url: string,
  headers?: Record<string, string>,
): Effect.Effect<string, HttpClientError.HttpClientError, HttpClient.HttpClient> =>
  Effect.gen(function* () {
    const client = yield* HttpClient.HttpClient;
    const request = HttpClientRequest.get(url).pipe(
      HttpClientRequest.setHeaders({
        accept: "text/html, text/calendar, application/json;q=0.9, */*;q=0.8",
        ...headers,
      }),
    );
    const response = yield* client.execute(request);
    return yield* response.text;
  });

const fetchSourceText = (
  source: CalendarSource,
  url: string,
  headers?: Record<string, string>,
): Effect.Effect<string, CalendarSourceError, HttpClient.HttpClient> =>
  fetchText(url, headers).pipe(
    Effect.mapError(
      (cause) =>
        new CalendarSourceError({
          source,
          message: `Failed to fetch ${source} calendar source`,
          cause,
        }),
    ),
  );

export const makeCalendarSourceProvider = (
  spec: CalendarSourceProviderSpec,
): CalendarSourceProvider => ({
  source: spec.source,
  fetchEvents: () =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const body = yield* fetchSourceText(spec.source, spec.url, spec.headers);
      return spec.parse(body, { now });
    }).pipe(Effect.provide(FetchHttpClient.layer)),
});
