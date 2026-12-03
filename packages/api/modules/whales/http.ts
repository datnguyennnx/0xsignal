import { Clock, Effect } from "effect";
import type { WhaleCoinSummary } from "@0xsignal/shared";
import type { WhaleService } from "./service";
import type { HttpError } from "../../platform/http/error-response";
import type { RouteHandler } from "../../platform/http/route-handler";
import { parseWhaleCoinSummaryQuery, parseWhalePositionsQuery } from "./query";

type WhaleHttpService = {
  readonly queryPositions: (typeof WhaleService.Service)["queryPositions"];
  readonly queryCoinSummary: (typeof WhaleService.Service)["queryCoinSummary"];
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
  {
    method: "GET",
    path: "/api/whales/coin-summary",
    handler: (_request, url, whale) =>
      Effect.gen(function* () {
        const query = yield* parseWhaleCoinSummaryQuery(url.searchParams);
        const summary = yield* whale.queryCoinSummary(query).pipe(Effect.mapError(mapServiceError));

        const fetchedAt = new Date(yield* Clock.currentTimeMillis).toISOString();
        const payload: WhaleCoinSummary = { ...summary, fetchedAt };
        return json({ data: payload }, 200, {
          "Cache-Control": "public, max-age=10, stale-while-revalidate=20",
        });
      }),
  },
];
