/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterEach, describe, expect, test } from "bun:test";

import { cleanup, renderDom } from "../../../../test/render";
import type { WhaleRace } from "../lib/whale-race";

import { WhaleRaceHeader } from "./whale-race-header";

const RACE: WhaleRace = {
  wallets: 2,
  positions: 3,
  long: { wallets: 1, positions: 2, notionalUsd: 150_000 },
  short: { wallets: 1, positions: 1, notionalUsd: 90_000 },
  missingLiquidationPx: 0,
};

afterEach(() => {
  cleanup();
});

describe("WhaleRaceHeader", () => {
  test("shows loading skeletons instead of stale price and change when both are missing", () => {
    const view = renderDom(
      <WhaleRaceHeader
        coin="BTC"
        price={null}
        change24h={null}
        race={RACE}
        shownCards={0}
        sparkline={null}
      />,
    );
    const text = view.container.textContent ?? "";
    const loadingRow = view.container.querySelector('[aria-busy="true"]');

    expect(loadingRow).not.toBeNull();
    expect(loadingRow?.textContent ?? "").toBe("");
    expect(loadingRow?.querySelectorAll('[data-slot="skeleton"]').length).toBe(2);
    expect(text).not.toContain("$70,000.00");
    expect(text).not.toContain("%");
    expect(text).toContain("2 whales");
    expect(text).toContain("3 positions");
  });

  test("renders the live price and signed change when both are present", () => {
    const view = renderDom(
      <WhaleRaceHeader
        coin="BTC"
        price={59_208}
        change24h={-1.92}
        race={RACE}
        shownCards={0}
        sparkline={null}
      />,
    );
    const text = view.container.textContent ?? "";

    expect(text).toContain("$59,208.00");
    expect(text).toContain("-1.92%");
    expect(view.container.querySelector('[aria-busy="true"]')).toBeNull();
    expect(view.container.querySelector('[data-slot="skeleton"]')).toBeNull();
  });

  test("keeps the live price but omits the delta when change is missing", () => {
    const view = renderDom(
      <WhaleRaceHeader
        coin="BTC"
        price={59_208}
        change24h={null}
        race={RACE}
        shownCards={0}
        sparkline={null}
      />,
    );
    const text = view.container.textContent ?? "";

    expect(text).toContain("$59,208.00");
    expect(text).not.toContain("%");
    expect(view.container.querySelector('[aria-busy="true"]')).toBeNull();
    expect(view.container.querySelector('[data-slot="skeleton"]')).toBeNull();
  });

  test("does not render a delta when the price is missing", () => {
    const view = renderDom(
      <WhaleRaceHeader
        coin="BTC"
        price={null}
        change24h={0}
        race={RACE}
        shownCards={0}
        sparkline={null}
      />,
    );
    const text = view.container.textContent ?? "";
    const loadingRow = view.container.querySelector('[aria-busy="true"]');

    expect(text).not.toContain("+0.00%");
    expect(loadingRow).not.toBeNull();
    expect(loadingRow?.textContent ?? "").toBe("");
    expect(loadingRow?.querySelectorAll('[data-slot="skeleton"]').length).toBe(2);
  });
});
