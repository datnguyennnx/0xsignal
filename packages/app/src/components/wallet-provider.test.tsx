/// <reference types="bun-types" />
import "../../test/setup";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { useState, type ReactNode } from "react";
import { createMemoryRouter } from "react-router";
import * as appToastersModule from "@/components/app-toasters";
import * as web3LoaderModule from "@/config/web3-loader";
import { stubModule } from "../../test/isolate";
import { cleanup, fireEvent, renderDom } from "../../test/render";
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

const routerWith = (element: ReactNode) =>
  createMemoryRouter([{ path: "/", element }], { initialEntries: ["/"] });

beforeAll(async () => {
  web3Loader = stubModule(web3LoaderModule, () => ({
    loadWeb3Config: () => walletChunk,
  }));
  ({ App } = await import("../App"));
});

beforeEach(() => {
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

  test("renders and updates the route while the wallet chunk is pending", async () => {
    const view = renderDom(<App router={routerWith(<RouteProbe />)} />);

    expect(view.getByText("ready:none:0")).not.toBeNull();
    expect(view.queryByText("wallet subtree")).toBeNull();

    fireEvent.click(view.getByRole("button", { name: "Increment" }));

    expect(view.getByText("ready:none:1")).not.toBeNull();

    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });

    expect(view.getByText("ready:none:1")).not.toBeNull();
    expect(view.queryByText("wallet subtree")).toBeNull();
  });
});
