/// <reference types="bun-types" />
import { afterAll, describe, expect, mock, test } from "bun:test";
import type { ReactElement } from "react";

import type { AsyncState } from "@/lib/async-state";
import type { ApiRule } from "@/services/api/alerts";

import { hasDom, renderMarkup } from "../../../../test/render";

let alertsState: AsyncState<ApiRule[]> = { status: "empty", reason: "first-use" };

mock.module("../hooks/use-alerts", () => ({
  useAlerts: () => ({
    state: alertsState,
    refetch: () => {},
  }),
}));

const { AlertsManager } = await import("./alerts-manager");

afterAll(() => {
  mock.restore();
});

function textOf(element: ReactElement): string {
  return renderMarkup(element)
    .replaceAll(/<[^>]*>/g, " ")
    .replaceAll(/\s+/g, " ")
    .trim();
}

describe.skipIf(!hasDom)("AlertsManager", () => {
  test("shows the first-use empty state", () => {
    alertsState = { status: "empty", reason: "first-use" };

    expect(textOf(<AlertsManager />)).toContain(
      "No alerts yet. Create one from a sentence or from the chart.",
    );
  });

  test("an idle query is not loading, so it paints no skeleton", () => {
    alertsState = { status: "idle" };

    const markup = renderMarkup(<AlertsManager />);

    expect(markup).not.toContain('aria-busy="true"');
    expect(textOf(<AlertsManager />)).toContain("No alerts yet.");
  });
});
