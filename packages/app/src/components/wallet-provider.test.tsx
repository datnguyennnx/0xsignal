/// <reference types="bun-types" />
import "../../test/setup";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  jest,
  spyOn,
  test,
} from "bun:test";
import { useState, type ReactNode } from "react";
import { createMemoryRouter } from "react-router";
import { act, waitFor } from "@testing-library/react";
import * as appToastersModule from "@/components/app-toasters";
import * as web3LoaderModule from "@/config/web3-loader";
import { stubModule } from "../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../test/render";
import { useAppStore } from "@/stores/use-app-store";
import {
  CONNECT_WALLET_KEYS,
  ConnectWalletMount,
  warmConnectDialog,
} from "./connect-wallet-loader";
import { scheduleIdlePrewarm, walletRuntimeSnapshot } from "./wallet-runtime";
import { WalletProvider, useWalletAddress, useWalletAvailable } from "./wallet-provider";

const sessionSpecifier = "./wallet-provider?session-isolated";
const sessionWallet = (await import(sessionSpecifier)) as typeof import("./wallet-provider");

const ADDRESS = "0x00000000000000000000000000000000000000a1";

const walletChunkResolve: { resolve: ((value: object) => void) | null } = { resolve: null };
const walletChunk = new Promise<object>((resolve) => {
  walletChunkResolve.resolve = resolve;
});

const appToasters = stubModule(appToastersModule, () => ({
  AppToasters: () => null,
}));

let web3Loader: ReturnType<typeof stubModule>;
let loadConfigCalls = 0;

let App: typeof import("../App").App;

function RouteProbe() {
  const [count, setCount] = useState(0);
  const available = useWalletAvailable();
  const address = useWalletAddress();
  return (
    <div>
      <p>{`${available ? "ready" : "idle"}:${address ?? "none"}:${count}`}</p>
      <button type="button" onClick={() => setCount((value) => value + 1)}>
        Increment
      </button>
      <WalletProvider>
        <p>wallet subtree</p>
      </WalletProvider>
    </div>
  );
}

function SessionProbe() {
  const { address, isConnected, disconnect } = sessionWallet.useWalletConnection();
  return (
    <>
      <p>{`${isConnected}:${address ?? "none"}`}</p>
      <button type="button" onClick={disconnect}>
        Disconnect
      </button>
    </>
  );
}

let hookProbeCalls = 0;

function HookProbe(): never {
  hookProbeCalls += 1;
  const error = new Error("`useConfig` must be used within `WagmiProvider`.");
  error.name = "WagmiProviderNotFoundError";
  throw error;
}

const routerWith = (element: ReactNode) =>
  createMemoryRouter([{ path: "/", element }], { initialEntries: ["/"] });

beforeAll(async () => {
  web3Loader = stubModule(web3LoaderModule, () => ({
    loadWeb3Config: () => {
      loadConfigCalls += 1;
      return walletChunk;
    },
  }));
  ({ App } = await import("../App"));
});

beforeEach(() => {
  loadConfigCalls = 0;
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

afterAll(async () => {
  const { config } = await import("@/config/web3");
  walletChunkResolve.resolve?.(config);
  await Promise.resolve();
  appToasters.restore();
  web3Loader?.restore();
});

describe("wallet provider", () => {
  test("reads the persisted session and clears it on disconnect", () => {
    window.localStorage.setItem(
      "wagmi.store",
      JSON.stringify({
        state: { current: "uid", connections: { value: [["uid", { accounts: [ADDRESS] }]] } },
      }),
    );

    const view = renderDom(<SessionProbe />);

    expect(view.getByText(`true:${ADDRESS}`)).not.toBeNull();

    fireEvent.click(view.getByRole("button", { name: "Disconnect" }));

    expect(view.getByText("false:none")).not.toBeNull();
  });

  test("defers idle prewarm behind a real timer after mount", () => {
    jest.useFakeTimers();
    const idleWindow = window as Window & {
      requestIdleCallback?:
        | ((callback: () => void, options?: { timeout: number }) => number)
        | undefined;
      cancelIdleCallback?: ((handle: number) => void) | undefined;
    };
    const savedIdle = idleWindow.requestIdleCallback;
    const savedCancel = idleWindow.cancelIdleCallback;
    Reflect.deleteProperty(idleWindow, "requestIdleCallback");
    Reflect.deleteProperty(idleWindow, "cancelIdleCallback");
    try {
      let runs = 0;
      const cancel = scheduleIdlePrewarm(() => {
        runs += 1;
      });
      jest.advanceTimersByTime(1199);
      expect(runs).toBe(0);
      jest.advanceTimersByTime(1);
      expect(runs).toBe(1);
      cancel();
    } finally {
      jest.useRealTimers();
      if (savedIdle !== undefined) Reflect.set(idleWindow, "requestIdleCallback", savedIdle);
      if (savedCancel !== undefined) Reflect.set(idleWindow, "cancelIdleCallback", savedCancel);
    }
  });

  test("does not request the wallet runtime when route wallet providers mount", async () => {
    const consoleError = spyOn(console, "error").mockImplementation(() => {});
    try {
      const view = renderDom(<App router={routerWith(<RouteProbe />)} />);

      expect(view.getByText("ready:none:0")).not.toBeNull();
      expect(view.getByText("wallet subtree")).not.toBeNull();
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
      expect(loadConfigCalls).toBe(0);
      expect(walletRuntimeSnapshot()).toBe(false);
      expect(consoleError).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });

  test("does not mount wagmi on a plain route until warm is requested", async () => {
    const view = renderDom(<App router={routerWith(<div>plain route</div>)} />);

    expect(view.getByText("plain route")).not.toBeNull();
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(loadConfigCalls).toBe(0);

    await act(async () => {
      warmConnectDialog();
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(loadConfigCalls).toBeGreaterThan(0);
    });
    expect(walletRuntimeSnapshot()).toBe(true);
  });

  test("renders and updates the route and wallet subtree while the wallet chunk is pending", async () => {
    const view = renderDom(<App router={routerWith(<RouteProbe />)} />);

    expect(view.getByText("ready:none:0")).not.toBeNull();
    expect(view.getByText("wallet subtree")).not.toBeNull();

    fireEvent.click(view.getByRole("button", { name: "Increment" }));

    expect(view.getByText("ready:none:1")).not.toBeNull();

    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });

    expect(view.getByText("ready:none:1")).not.toBeNull();
    expect(view.getByText("wallet subtree")).not.toBeNull();
  });

  test("holds wagmi hook consumers behind the pending fallback until the provider is ready", () => {
    hookProbeCalls = 0;
    const consoleError = spyOn(console, "error").mockImplementation(() => {});
    try {
      const view = renderDom(
        <App
          router={routerWith(
            <WalletProvider fallback={<p>wallet pending</p>}>
              <HookProbe />
            </WalletProvider>,
          )}
        />,
      );

      expect(view.getByText("wallet pending")).not.toBeNull();
      expect(hookProbeCalls).toBe(0);
      expect(consoleError).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });

  test("opens the connect shell without invoking wagmi hooks while the runtime is pending", async () => {
    const key = CONNECT_WALLET_KEYS.nav;
    useAppStore.getState().openConnectWallet(key);
    const consoleError = spyOn(console, "error").mockImplementation(() => {});
    try {
      const view = renderDom(<App router={routerWith(<ConnectWalletMount mountKey={key} />)} />);

      await waitFor(() => {
        expect(view.getByRole("dialog", { name: "Connect Wallet" })).not.toBeNull();
      });
      expect(view.baseElement.querySelector("[data-wallet-panels-loading]")).not.toBeNull();
      expect(consoleError).not.toHaveBeenCalled();
      view.unmount();
    } finally {
      useAppStore.getState().closeConnectWallet(key);
      consoleError.mockRestore();
    }
  });
});
