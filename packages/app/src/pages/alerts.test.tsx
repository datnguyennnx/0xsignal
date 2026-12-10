/// <reference types="bun-types" />
import "../../test/setup";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";

import { loginPath } from "@/lib/route-registry";
import { useAuthStore } from "@/stores/use-auth-store";

import { cleanup, renderDom } from "../../test/render";
import { AlertsPage } from "./alerts";

const originalFetch = globalThis.fetch;
let fetchCalls: string[] = [];

const ANONYMOUS = {
  token: null,
  isAuthenticated: false,
  isLoading: false,
  user: null,
  hasLinkedWallet: false,
} as const;

function renderAlertsRoute() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderDom(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/alerts"]}>
        <AlertsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  fetchCalls = [];
  globalThis.fetch = Object.assign(
    (input: RequestInfo | URL) => {
      fetchCalls.push(input instanceof Request ? input.url : String(input));
      return Promise.reject(new Error("unexpected fetch"));
    },
    { preconnect: () => {} },
  ) as typeof fetch;
  useAuthStore.setState({ ...ANONYMOUS });
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  cleanup();
});

describe("AlertsPage signed out", () => {
  test("an anonymous direct load asks for sign-in instead of painting the skeleton", () => {
    const view = renderAlertsRoute();

    expect(view.getByText("Sign in to view your alerts")).toBeDefined();
    expect(view.container.querySelector('[aria-busy="true"]')).toBeNull();

    const signIn = view.container.querySelector(`a[href="${loginPath()}"]`);
    expect(signIn?.textContent ?? "").toContain("Sign In");

    expect(fetchCalls.filter((url) => url.includes("/alerts"))).toHaveLength(0);
  });
});
