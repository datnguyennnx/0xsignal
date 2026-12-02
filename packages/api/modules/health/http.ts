import { Effect } from "effect";
import { asHttpError } from "../../platform/http/error-response";
import type { RouteHandler } from "../../platform/http/route-handler";
import type { HealthService } from "./service";

type HealthHttpService = {
  readonly check: (typeof HealthService.Service)["check"];
};

type BuildHealthRoutesParams = {
  readonly json: (body: unknown, status?: number, headers?: Record<string, string>) => Response;
};

export const buildHealthRoutes = ({
  json,
}: BuildHealthRoutesParams): Array<{
  method: string;
  path: string;
  handler: RouteHandler<HealthHttpService>;
}> => [
  {
    method: "GET",
    path: "/api/health",
    handler: (_request, _url, health) =>
      Effect.gen(function* () {
        const body = yield* health
          .check()
          .pipe(Effect.mapError((error) => asHttpError(error.status, error.message)));
        return json({ data: body });
      }),
  },
];
