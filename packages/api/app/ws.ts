import { Effect, Option } from "effect";
import { AlertsNotifier } from "../modules/alerts/notifier";
import { AlertsIdentity } from "../modules/alerts/subject";
import { createAlertsWsEndpoint } from "../modules/alerts/ws";
import type { MarketStreamHubPort } from "../modules/market-data";
import { createMarketWsEndpoint, WS_IDLE_TIMEOUT_SECONDS } from "../modules/market-data/ws";
import type { WsServerSetup } from "../platform/http/server";
import type { RunSocketWork } from "../platform/http/ws";
import type { RunAppEffect, WsTransportEndpoint } from "../platform/http/ws/upgrade";

const requireService = <A>(service: Option.Option<A>, name: string): A => {
  if (Option.isNone(service)) throw new Error(`${name} must be provided by the app runtime`);
  return service.value;
};

/**
 * The notifier must be the instance the alerts worker publishes to, so both
 * services come from the live runtime. AppLayer's public type names only
 * RequestEnvironment, which hides AlertsNotifier; this composition boundary is
 * where that knowledge lives.
 */
const prepareAlertsWs = (run: RunAppEffect): Promise<WsTransportEndpoint> => {
  const effect: Effect.Effect<WsTransportEndpoint> = Effect.gen(function* () {
    const notifier = requireService(yield* Effect.serviceOption(AlertsNotifier), "AlertsNotifier");
    const identity = requireService(yield* Effect.serviceOption(AlertsIdentity), "AlertsIdentity");
    return createAlertsWsEndpoint(notifier, identity, run);
  });
  return run(effect);
};

export const createWsSetup = (hub: MarketStreamHubPort, run: RunSocketWork): WsServerSetup => ({
  idleTimeoutSeconds: WS_IDLE_TIMEOUT_SECONDS,
  endpoints: [createMarketWsEndpoint(hub, run), { prepare: prepareAlertsWs }],
});
