/// <reference types="bun-types" />
import "../../test/setup";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router";

import { registerAuthTokenBridge } from "@/lib/auth-token";
import { useAuthStore } from "@/stores/use-auth-store";
import { type CapturedRequest, jsonResponse, stubFetch } from "@/test/fixtures";
import { cleanup, renderDom } from "../../test/render";

import { AuthCallbackPage } from "./auth-callback";
import { isAborted } from "./auth-callback-utils";

const realFetch = globalThis.fetch;

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderDom(
    createElement(
      QueryClientProvider,
      { client },
      createElement(
        MemoryRouter,
        { initialEntries: ["/auth/callback?code=test-code"] },
        createElement(AuthCallbackPage),
      ),
    ),
  );
};

const requestsTo = (calls: CapturedRequest[], path: string): CapturedRequest[] =>
  calls.filter((call) => call.url.endsWith(path));

beforeEach(() => {
  // Other test files re-register the process-wide bridge; point it back at the store.
  registerAuthTokenBridge({
    read: () => useAuthStore.getState().token,
    write: (token) => {
      useAuthStore.getState().setToken(token);
    },
  });
  useAuthStore.setState({
    token: null,
    isAuthenticated: false,
    isLoading: false,
    user: null,
    hasLinkedWallet: false,
    hasUnverifiedWallet: false,
  });
  window.history.replaceState({}, "", "/auth/callback?code=test-code");
});

afterEach(() => {
  cleanup();
  globalThis.fetch = realFetch;
  window.history.replaceState({}, "", "/");
  useAuthStore.setState({
    token: null,
    isAuthenticated: false,
    user: null,
    hasLinkedWallet: false,
    hasUnverifiedWallet: false,
  });
});

describe("isAborted", () => {
  test("allows navigation while the request is still live", () => {
    const controller = new AbortController();

    expect(isAborted(controller.signal)).toBe(false);
    expect(isAborted()).toBe(false);
  });

  test("blocks navigation after the effect cleanup aborts the request", () => {
    const controller = new AbortController();
    controller.abort();

    expect(isAborted(controller.signal)).toBe(true);
  });
});

describe("AuthCallbackPage", () => {
  test("a failed profile fetch is shown as an error instead of being swallowed", async () => {
    const calls = stubFetch((url: string) => {
      if (url.endsWith("/auth/token")) return jsonResponse({ accessToken: "sign-in-token" });
      if (url.endsWith("/auth/me")) return jsonResponse({ error: "profile unavailable" }, 500);
      return jsonResponse({});
    });

    const view = renderPage();

    await waitFor(() => {
      expect(view.container.textContent).toContain("Profile unavailable");
    });

    expect(view.getByText("Retry")).toBeDefined();
    expect(requestsTo(calls, "/auth/token")).toHaveLength(1);
    expect(useAuthStore.getState().token).toBe("sign-in-token");
  });

  test("retry re-reads the profile without replaying the single-use code", async () => {
    const calls = stubFetch((url: string) => {
      if (url.endsWith("/auth/token")) return jsonResponse({ accessToken: "sign-in-token" });
      if (url.endsWith("/auth/me")) return jsonResponse({ error: "profile unavailable" }, 500);
      return jsonResponse({});
    });

    const view = renderPage();
    await waitFor(() => {
      expect(view.container.textContent).toContain("Profile unavailable");
    });

    fireEvent.click(view.getByText("Retry"));

    await waitFor(() => {
      expect(requestsTo(calls, "/auth/me")).toHaveLength(2);
    });
    expect(requestsTo(calls, "/auth/token")).toHaveLength(1);
  });

  test("a failed code exchange renders the sign-in error", async () => {
    const calls = stubFetch((url: string) => {
      if (url.endsWith("/auth/token")) return jsonResponse({ error: "invalid code" }, 400);
      return jsonResponse({});
    });

    const view = renderPage();

    await waitFor(() => {
      expect(view.container.textContent).toContain("Authentication failed");
    });

    expect(useAuthStore.getState().token).toBeNull();
    expect(requestsTo(calls, "/auth/me")).toHaveLength(0);
  });
});
