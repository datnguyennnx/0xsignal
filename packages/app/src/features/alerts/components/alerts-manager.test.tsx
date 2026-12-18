/// <reference types="bun-types" />
import { afterAll, describe, expect, test } from "bun:test";
import type { ReactElement } from "react";

import type { AsyncState } from "@/lib/async-state";
import type { ApiRule } from "@/services/api/alerts";

import { renderMarkup } from "../../../../test/render";
import { stubModule } from "../../../../test/isolate";

import * as alertsModule from "../hooks/use-alerts";

let alertsState: AsyncState<ApiRule[]> = { status: "empty", reason: "first-use" };

const alerts = stubModule(alertsModule, () => ({
  useAlerts: () => ({
    state: alertsState,
    refetch: () => {},
  }),
}));

const { AlertsManager } = await import("./alerts-manager");

afterAll(() => {
  alerts.restore();
});

function textOf(element: ReactElement): string {
  return renderMarkup(element)
    .replaceAll(/<[^>]*>/g, " ")
    .replaceAll(/\s+/g, " ")
    .trim();
}

describe("AlertsManager", () => {
  if (typeof document === "undefined") {
    test("fails loudly because the DOM is missing", () => {
      throw new Error(
        "AlertsManager tests need a DOM; test/setup did not install happy-dom. Fail instead of skipping.",
      );
    });
    return;
  }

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
