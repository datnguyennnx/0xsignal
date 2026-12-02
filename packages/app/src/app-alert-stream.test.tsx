/// <reference types="bun-types" />
import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { waitFor } from "@testing-library/react";
import { createElement } from "react";

import "../test/setup";
import { cleanup, renderDom } from "../test/render";
import { useAuthStore } from "@/stores/use-auth-store";
import { AlertStreamMount } from "./App";

const realError = console.error;
console.error = () => {};
afterAll(() => {
  console.error = realError;
  cleanup();
});

const setAuth = (isAuthenticated: boolean): void => {
  useAuthStore.setState({ token: isAuthenticated ? "test-token" : null, isAuthenticated });
};

/** The hook opens a socket on mount; these tests count constructions instead of dialing. */
class FakeWebSocket {
  static readonly opened: FakeWebSocket[] = [];

  closed = 0;

  constructor(readonly url: string) {
    FakeWebSocket.opened.push(this);
  }

  addEventListener(): void {}
  close(): void {
    this.closed += 1;
  }
}

afterEach(() => {
  cleanup();
  setAuth(false);
  FakeWebSocket.opened.length = 0;
});

const realWebSocket = globalThis.WebSocket;

const renderMount = () => {
  const client = new QueryClient();
  return renderDom(createElement(QueryClientProvider, { client }, createElement(AlertStreamMount)));
};

beforeAll(() => {
  Object.defineProperty(globalThis, "WebSocket", {
    configurable: true,
    writable: true,
    value: FakeWebSocket,
  });
});

afterAll(() => {
  Object.defineProperty(globalThis, "WebSocket", {
    configurable: true,
    writable: true,
    value: realWebSocket,
  });
});

describe("AlertStreamMount", () => {
  test("throws outside a QueryClientProvider", () => {
    expect(() => renderDom(createElement(AlertStreamMount))).toThrow(/No QueryClient set/);
    expect(FakeWebSocket.opened).toHaveLength(0);
  });

  test("renders without a socket while signed out", () => {
    setAuth(false);

    const view = renderMount();

    expect(view.container.innerHTML).toBe("");
    expect(FakeWebSocket.opened).toHaveLength(0);
  });

  test("opens one stream while signed in", () => {
    setAuth(true);

    const view = renderMount();

    expect(view.container.innerHTML).toBe("");
    expect(FakeWebSocket.opened).toHaveLength(1);
  });

  test("sign-in opens exactly one socket and sign-out closes it", async () => {
    setAuth(false);

    renderMount();
    expect(FakeWebSocket.opened).toHaveLength(0);

    setAuth(true);
    await waitFor(() => {
      expect(FakeWebSocket.opened).toHaveLength(1);
    });

    const socket = FakeWebSocket.opened[0];
    if (socket === undefined) throw new Error("expected one socket after sign-in");

    setAuth(false);
    await waitFor(() => {
      expect(socket.closed).toBe(1);
    });

    expect(FakeWebSocket.opened).toHaveLength(1);
  });
});
