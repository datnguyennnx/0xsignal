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

const { AlertsAuthLoading, AlertsManager } = await import("./alerts-manager");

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

  test("loading mirrors the alert-row switch track and delete button sizes", () => {
    alertsState = { status: "loading" };

    const markup = renderMarkup(<AlertsManager />);

    expect(markup).toContain('aria-busy="true"');
    expect(markup.match(/min-h-\[3\.5rem\]/g)).toHaveLength(3);
    expect(markup).toContain("divide-y divide-border");
    expect(markup).toContain("flex shrink-0 items-center gap-2");
    expect(markup).toContain("h-[1.25rem] w-[2.25rem] rounded-full");
    expect(markup.match(/size-\[2\.25rem\]/g)).toHaveLength(3);
    expect(markup).not.toContain("h-control w-16");
  });

  test("auth loading paints the page header, description, and list rows at the top", () => {
    const markup = renderMarkup(<AlertsAuthLoading />);

    expect(markup).toContain('aria-label="Loading alerts"');
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain("type-title");
    expect(markup).toContain("h-control w-24 shrink-0");
    expect(markup.match(/min-h-\[3\.5rem\]/g)).toHaveLength(3);
    expect(markup).toContain("divide-y divide-border");
    expect(markup).not.toContain("items-center justify-center");
    expect(markup).not.toContain("h-[15rem]");
  });
});
