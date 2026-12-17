import { describe, expect, it } from "bun:test";
import { Effect } from "effect";
import { AccountNotFound, WalletAddressClaimed } from "../../domain/errors";
import type { CreateExchangeAccountParams } from "./repo-ports.types";
import { pgExchangeAccountRepo } from "./exchange-account.repo.pg";

type Row = Record<string, unknown>;
type Rows = readonly Row[];

type QueryKind = "exchange" | "count" | "insert" | "account";

/**
 * Classifies by query shape rather than exact text, so casing, whitespace and
 * statement order can change without rewriting the stub. Unknown SQL fails loudly.
 */
const queryKind = (sql: string): QueryKind => {
  const normalised = sql.toLowerCase().replaceAll(/\s+/g, " ").trim();
  if (normalised.startsWith("insert into exchange_accounts")) return "insert";
  if (normalised.includes("count(")) return "count";
  if (normalised.includes("from exchanges")) return "exchange";
  if (normalised.includes("from exchange_accounts")) return "account";
  throw new Error(`unrecognised query: ${sql}`);
};

const poolAnswering = (
  answers: Partial<Record<QueryKind, () => Rows>>,
): NonNullable<import("pg").Pool> =>
  ({
    query: async (sql: string) => {
      const answer = answers[queryKind(sql)];
      if (answer === undefined) throw new Error(`unanswered query: ${sql}`);
      return { rows: answer() };
    },
  }) as unknown as NonNullable<import("pg").Pool>;

const account: CreateExchangeAccountParams = {
  userId: "user-1",
  exchangeSlug: "deepbook",
  nodeType: "wallet",
  walletAddress: "0xabc",
  label: "Main",
};

const insertedRow: Row = {
  id: "acc-1",
  user_id: "user-1",
  exchange_id: "ex-1",
  node_type: "wallet",
  parent_id: null,
  wallet_address: "0xabc",
  chain: null,
  label: "Main",
  color: null,
  sort_order: 0,
  is_active: true,
  is_primary: true,
  verified_at: null,
  metadata: null,
  created_at: new Date("2026-01-01T00:00:00.000Z"),
  updated_at: "2026-01-02T00:00:00.000Z",
};

const uniqueViolation = (constraint: string): Error =>
  Object.assign(new Error("duplicate key value violates unique constraint"), {
    code: "23505",
    constraint,
  });

describe("pgExchangeAccountRepo.create", () => {
  it("reports a missing exchange as an AccountNotFound failure, not a defect", async () => {
    const repo = pgExchangeAccountRepo(poolAnswering({ exchange: () => [] }));

    // flip only resolves for a typed failure; a defect would reject this await.
    const error = await Effect.runPromise(Effect.flip(repo.create(account)));

    expect(error).toBeInstanceOf(AccountNotFound);
    expect(error).toMatchObject({ _tag: "AccountNotFound", accountId: "exchange:deepbook" });
  });

  it("maps the inserted row on the success path", async () => {
    const repo = pgExchangeAccountRepo(
      poolAnswering({
        exchange: () => [{ id: "ex-1" }],
        count: () => [{ cnt: 0 }],
        insert: () => [insertedRow],
      }),
    );

    const created = await Effect.runPromise(repo.create(account));

    expect(created).toMatchObject({
      id: "acc-1",
      userId: "user-1",
      exchangeId: "ex-1",
      walletAddress: "0xabc",
      isPrimary: true,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
    expect(created.parentId).toBeUndefined();
    expect(created.metadata).toEqual({});
  });

  it("maps a wallet-address unique violation to WalletAddressClaimed", async () => {
    const repo = pgExchangeAccountRepo(
      poolAnswering({
        exchange: () => [{ id: "ex-1" }],
        count: () => [{ cnt: 0 }],
        insert: () => {
          throw uniqueViolation("uq_exchange_accounts_wallet_address");
        },
      }),
    );

    const error = await Effect.runPromise(Effect.flip(repo.create(account)));

    expect(error).toBeInstanceOf(WalletAddressClaimed);
    expect(error).toMatchObject({ _tag: "WalletAddressClaimed", walletAddress: "0xabc" });
  });
});

describe("pgExchangeAccountRepo.findById", () => {
  it("reports a missing row as an AccountNotFound failure, not a defect", async () => {
    const repo = pgExchangeAccountRepo(poolAnswering({ account: () => [] }));

    const error = await Effect.runPromise(Effect.flip(repo.findById("missing", "user-1")));

    expect(error).toBeInstanceOf(AccountNotFound);
    expect(error).toMatchObject({ _tag: "AccountNotFound", accountId: "missing" });
  });
});
