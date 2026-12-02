import { Clock, Effect } from "effect";
import type { WhaleService } from "./service";
import type { HttpError } from "../../platform/http/error-response";
import type { RouteHandler } from "../../platform/http/route-handler";
import { parseWhalePositionsQuery } from "./query";

type WhaleHttpService = {
  readonly queryPositions: (typeof WhaleService.Service)["queryPositions"];
};

type BuildWhaleRoutesParams = {
  readonly json: (body: unknown, status?: number, headers?: Record<string, string>) => Response;
  readonly mapServiceError: (error: unknown) => HttpError;
};

export const buildWhaleRoutes = ({
  json,
  mapServiceError,
}: BuildWhaleRoutesParams): Array<{
  method: string;
  path: string;
  handler: RouteHandler<WhaleHttpService>;
}> => [
  {
    method: "GET",
    path: "/api/whales/positions",
    handler: (_request, url, whale) =>
      Effect.gen(function* () {
        const query = yield* parseWhalePositionsQuery(url.searchParams);
        const page = yield* whale.queryPositions(query).pipe(Effect.mapError(mapServiceError));

        const fetchedAt = new Date(yield* Clock.currentTimeMillis).toISOString();
        return json({
          data: {
            positions: page.positions,
            nextCursor: page.nextCursor,
            fetchedAt,
          },
        });
      }),
  },
];
