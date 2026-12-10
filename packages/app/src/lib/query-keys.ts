import { alertsKeys, alertsNamespacePolicy } from "./query-keys/alerts";
import { marketKeys, marketNamespacePolicy } from "./query-keys/market";
import { portfolioKeys, portfolioNamespacePolicy } from "./query-keys/portfolio";
import { userKeys, userNamespacePolicy } from "./query-keys/user";
import { whalesKeys, whalesNamespacePolicy } from "./query-keys/whales";

export { markBucket } from "./query-keys/whales";

/**
 * Query key hierarchy — single source of truth for all React Query keys.
 *
 * Convention:
 * - Each domain has a `leaf` for prefix matching and an `all` array for broad invalidation.
 * - User keys include `address` to scope per-wallet; invalidation uses `user.all` prefix.
 * - Market keys scope per-symbol for real-time data.
 * - Asset keys scope per-symbol for static/rarely-changing asset metadata.
 */
export const queryKeys = {
  ...marketKeys,
  ...portfolioKeys,
  ...userKeys,
  ...whalesKeys,
  ...alertsKeys,
} as const;

export type CachePrivacy = "account" | "viewer" | "public";

export interface QueryNamespacePolicy {
  readonly root: readonly string[];
  readonly privacy: CachePrivacy;
  readonly resyncOnWake: boolean;
}

export const queryNamespacePolicy = {
  ...userNamespacePolicy,
  ...alertsNamespacePolicy,
  ...whalesNamespacePolicy,
  ...marketNamespacePolicy,
  ...portfolioNamespacePolicy,
} satisfies Record<keyof typeof queryKeys, QueryNamespacePolicy>;

const policyRoots = (keep: (policy: QueryNamespacePolicy) => boolean): (readonly string[])[] =>
  Object.values(queryNamespacePolicy)
    .filter((policy) => keep(policy))
    .map((policy) => policy.root);

export const sessionQueryRoots: readonly (readonly string[])[] = policyRoots(
  (policy) => policy.privacy === "account",
);

export const privateQueryRoots: readonly (readonly string[])[] = policyRoots(
  (policy) => policy.privacy !== "public",
);

export const resyncQueryRoots: readonly (readonly string[])[] = policyRoots(
  (policy) => policy.resyncOnWake,
);
