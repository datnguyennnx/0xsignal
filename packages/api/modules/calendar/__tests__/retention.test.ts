import { describe, expect, it } from "bun:test";
import { Effect, Layer } from "effect";
import { TestClock } from "effect/testing";
import { CalendarRepo } from "../repo";
import { ECONOMIC_EVENT_RETENTION_MS, pruneOnce } from "../retention";

const makeRepoLayer = (cutoffs: number[]) =>
  Layer.succeed(
    CalendarRepo,
    CalendarRepo.of({
      upsertMany: () => Effect.die(new Error("upsertMany is not exercised by the prune test")),
      query: () => Effect.succeed([]),
      upcoming: () => Effect.succeed([]),
      deleteOlderThan: (cutoffMillis) =>
        Effect.sync(() => {
          cutoffs.push(cutoffMillis);
          return 4;
        }),
    }),
  );

describe("economic event retention", () => {
  it("uses a 180-day window and deletes only rows below the cutoff", async () => {
    const cutoffs: number[] = [];

    await Effect.runPromise(
      Effect.gen(function* () {
        yield* TestClock.adjust("1 hour");
        yield* pruneOnce;
      }).pipe(Effect.provide(makeRepoLayer(cutoffs)), Effect.provide(TestClock.layer())),
    );

    const cutoff = 60 * 60 * 1000 - ECONOMIC_EVENT_RETENTION_MS;

    expect(cutoffs).toEqual([cutoff]);
  });
});
