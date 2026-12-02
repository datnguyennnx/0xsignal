/// <reference types="bun-types" />
import "../../../../test/setup";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { waitFor } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router";

import { type CapturedRequest, stubFetch } from "../../../test/fixtures";
import { cleanup, renderDom } from "../../../../test/render";
import { registerAuthTokenBridge } from "@/lib/auth-token";
import { useAuthStore } from "@/stores/use-auth-store";

import { AlertBell } from "./notification-center";

const DELIVERIES = { deliveries: [], unread: 0 };
const realFetch = globalThis.fetch;

const deliveriesCalls = (calls: CapturedRequest[]): CapturedRequest[] =>
  calls.filter((call) => call.url.includes("/alerts/deliveries"));

const renderBell = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderDom(
    createElement(
      QueryClientProvider,
      { client },
      createElement(MemoryRouter, null, createElement(AlertBell)),
    ),
  );
};

beforeEach(() => {
  // Other test files re-register the process-wide bridge; point it back at the store.
  registerAuthTokenBridge({
    read: () => useAuthStore.getState().token,
    write: (token) => {
      useAuthStore.getState().setToken(token);
    },
  });
});

afterEach(() => {
  cleanup();
  globalThis.fetch = realFetch;
  useAuthStore.setState({ token: null, isAuthenticated: false });
});

describe("AlertBell auth gating", () => {
  test("an anonymous bell renders without reading deliveries", async () => {
    const calls = stubFetch(DELIVERIES);
    useAuthStore.setState({ token: null, isAuthenticated: false });

    const view = renderBell();
    // A microtask boundary drains the mount effect so the disabled query proves
    // it never schedules a fetch.
    await Promise.resolve();

    expect(view.container.textContent).toContain("Alerts");
    expect(deliveriesCalls(calls)).toHaveLength(0);
  });

  test("a signed-in bell reads deliveries once", async () => {
    const calls = stubFetch(DELIVERIES);
    useAuthStore.setState({ token: "test-token", isAuthenticated: true });

    renderBell();

    await waitFor(() => {
      expect(deliveriesCalls(calls)).toHaveLength(1);
    });
  });
});
