import { useCallback, useSyncExternalStore, type JSX } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { PageShell } from "@/components/page-shell";
import { WhalePositionsTable } from "@/features/whales/components/whale-positions-table";
import { MobileWhalePositions } from "@/features/whales/mobile/mobile-whales";
import { ErrorBoundary } from "@/components/error-boundary";
import { Surface } from "@/components/surface/surface";
import { useFormFactor } from "@/lib/form-factor";
import type { WhalePositionsPageLike } from "@/features/whales/lib/coin-models";

const WHALE_POSITIONS_KEY = ["whales", "positions"] as const;

interface WhalePositionsQueryData {
  readonly pages: readonly WhalePositionsPageLike[];
}

function isWhalePositionsPage(value: unknown): value is WhalePositionsPageLike {
  return (
    typeof value === "object" &&
    value !== null &&
    "positions" in value &&
    Array.isArray(value.positions)
  );
}

function isWhalePositionsQueryData(value: unknown): value is WhalePositionsQueryData {
  return (
    typeof value === "object" &&
    value !== null &&
    "pages" in value &&
    Array.isArray(value.pages) &&
    value.pages.every((page) => isWhalePositionsPage(page))
  );
}

interface WalletCountSnapshot {
  readonly refs: readonly unknown[];
  readonly count: number;
}

const walletCounts = new WeakMap<QueryClient, WalletCountSnapshot>();

function isWhalePositionsQueryKey(queryKey: unknown): boolean {
  if (!Array.isArray(queryKey)) return false;
  const parts: readonly unknown[] = queryKey;
  return WHALE_POSITIONS_KEY.every((part, index) => parts[index] === part);
}

function sameDataRefs(left: readonly unknown[], right: readonly unknown[]): boolean {
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) return false;
  }
  return true;
}

function countUniqueWallets(client: QueryClient): number {
  const queries = client.getQueryCache().findAll({ queryKey: WHALE_POSITIONS_KEY });
  const refs = queries.map((query) => query.state.data);
  const cached = walletCounts.get(client);
  if (cached !== undefined && sameDataRefs(cached.refs, refs)) return cached.count;

  const wallets = new Set<string>();
  for (const query of queries) {
    const data = query.state.data;
    if (!isWhalePositionsQueryData(data)) continue;
    for (const page of data.pages) {
      for (const position of page.positions) wallets.add(position.userAddress);
    }
  }
  const count = wallets.size;
  walletCounts.set(client, { refs, count });
  return count;
}

function WhaleWalletMetric() {
  const client = useQueryClient();
  const subscribe = useCallback(
    (onChange: () => void) =>
      client.getQueryCache().subscribe((event) => {
        if (isWhalePositionsQueryKey(event.query.queryKey)) onChange();
      }),
    [client],
  );
  const getSnapshot = useCallback(() => countUniqueWallets(client), [client]);
  const wallets = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  return (
    <>
      {wallets} unique {wallets === 1 ? "wallet" : "wallets"}
    </>
  );
}

export function WhalesPage(): JSX.Element {
  const navigate = useNavigate();
  const formFactor = useFormFactor();

  const handleSelectWallet = useCallback(
    (address: string) => {
      void navigate(`/whales/${address}`);
    },
    [navigate],
  );

  return (
    <PageShell title="Whales" variant="fill" metric={<WhaleWalletMetric />}>
      <ErrorBoundary>
        {formFactor === "expanded" ? (
          <Surface
            surfaceRole="card"
            as="section"
            className="flex flex-1 min-h-0 flex-col gap-section overflow-hidden p-(--panel-pad) [&_thead]:[--well-fill:var(--surface-base)]"
          >
            <h2 className="shrink-0 text-lg font-semibold">Whale Positions</h2>
            <WhalePositionsTable onSelectWallet={handleSelectWallet} />
          </Surface>
        ) : (
          <MobileWhalePositions onSelectWallet={handleSelectWallet} />
        )}
      </ErrorBoundary>
    </PageShell>
  );
}
