import { Clock, Effect } from "effect";
import type { CalendarService } from "./service";
import type { HttpError } from "../../platform/http/error-response";
import type { RouteHandler } from "../../platform/http/route-handler";
import { parseCalendarQuery } from "./query";

type CalendarHttpService = {
  readonly query: (typeof CalendarService.Service)["query"];
};

type BuildCalendarRoutesParams = {
  readonly json: (body: unknown, status?: number, headers?: Record<string, string>) => Response;
  readonly mapServiceError: (error: unknown) => HttpError;
};

export const buildCalendarRoutes = ({
  json,
  mapServiceError,
}: BuildCalendarRoutesParams): Array<{
  method: string;
  path: string;
  handler: RouteHandler<CalendarHttpService>;
}> => [
  {
    method: "GET",
    path: "/api/calendar",
    handler: (_request, url, calendar) =>
      Effect.gen(function* () {
        const query = yield* parseCalendarQuery(url.searchParams);
        const events = yield* calendar.query(query).pipe(Effect.mapError(mapServiceError));

        const fetchedAt = new Date(yield* Clock.currentTimeMillis).toISOString();
        return json({
          data: {
            events,
            sources: [...new Set(events.map((event) => event.source))],
            fetchedAt,
          },
        });
      }),
  },
];
