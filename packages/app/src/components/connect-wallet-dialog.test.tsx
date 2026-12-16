/// <reference types="bun-types" />
import "../../test/setup";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  mock,
  spyOn,
  test,
} from "bun:test";
import { Window } from "happy-dom";
import { createElement, useState } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, waitFor, within } from "@testing-library/react";

import { jsonResponse, stubFetch } from "@/test/fixtures";
import { captureGlobals, stubModule } from "../../test/isolate";
import { restoreDomGlobals } from "../../test/setup";

const DOM_GLOBALS = [
  "Node",
  "Element",
  "HTMLElement",
  "HTMLInputElement",
  "HTMLButtonElement",
  "HTMLAnchorElement",
  "HTMLTemplateElement",
  "SVGElement",
  "DocumentFragment",
  "Event",
  "MouseEvent",
  "KeyboardEvent",
  "FocusEvent",
  "MutationObserver",
  "ResizeObserver",
  "DOMRect",
  "getComputedStyle",
  "requestAnimationFrame",
  "cancelAnimationFrame",
  "matchMedia",
] as const;

const restoreGlobals = captureGlobals([
  "window",
  "document",
  "navigator",
  "location",
  "history",
  ...DOM_GLOBALS,
]);

// The DOM globals live in one shared Bun process and an SSR test removes them.
// Reinstall a realm so this file's behavior tests run regardless of file order.
function ensureDom(): void {
  if (globalThis.document !== undefined) return;
  const window = new Window({ url: "http://localhost/" });
  const globals: Record<string, unknown> = {
    window,
    document: window.document,
    navigator: window.navigator,
    location: window.location,
    history: window.history,
  };
  for (const name of DOM_GLOBALS) {
    const value: unknown = Reflect.get(window, name);
    globals[name] = typeof value === "function" ? value.bind(window) : value;
  }
  for (const [name, value] of Object.entries(globals)) {
    try {
      Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    } catch {
      // a non-configurable global keeps its own implementation
    }
  }
}

ensureDom();

const ROOT_FONT_SIZE_PX = 16;
const reducedMotion = { matches: false };

function mediaMatches(query: string): boolean {
  if (query.includes("prefers-reduced-motion")) {
    return query.includes("reduce") ? reducedMotion.matches : !reducedMotion.matches;
  }
  const widthPx = window.innerWidth;
  for (const match of query.matchAll(/(min|max)-width:\s*([\d.]+)(rem|px)?/g)) {
    const amount = Number(match[2] ?? "0");
    const boundPx = match[3] === "rem" ? amount * ROOT_FONT_SIZE_PX : amount;
    if (match[1] === "min" && widthPx < boundPx) return false;
    if (match[1] === "max" && widthPx > boundPx) return false;
  }
  return query.includes("width");
}

function createMediaQueryList(media: string): MediaQueryList {
  return {
    media,
    matches: mediaMatches(media),
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  } as unknown as MediaQueryList;
}

const initialMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
const initialInnerWidth = Object.getOwnPropertyDescriptor(window, "innerWidth");

function setViewport(widthRem: number): void {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: widthRem * ROOT_FONT_SIZE_PX,
  });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => createMediaQueryList(query),
  });
}

function restoreViewport(): void {
  if (initialMatchMedia === undefined) Reflect.deleteProperty(window, "matchMedia");
  else Object.defineProperty(window, "matchMedia", initialMatchMedia);
  if (initialInnerWidth === undefined) Reflect.deleteProperty(window, "innerWidth");
  else Object.defineProperty(window, "innerWidth", initialInnerWidth);
  reducedMotion.matches = false;
}

const CONNECTORS = [
  { id: "metaMask", name: "MetaMask" },
  { id: "coinbaseWallet", name: "Coinbase Wallet" },
];

const ADDRESS = "0x00000000000000000000000000000000000000a1";

// A ref-like flag the mocked hook reads on every render, so a rerender can
// simulate a wallet connecting while the dialog stays open.
let connected = false;

interface MockConnector {
  id?: string;
  name?: string;
}

interface MockConnectOptions {
  mutation?: {
    onError?: (error: Error, variables: { connector: MockConnector }) => void;
    onSuccess?: (
      data: { accounts: Array<string | { address?: string }> },
      variables: { connector: MockConnector },
    ) => void | Promise<void>;
  };
}

let connectCalls = 0;
let connectPending = false;
let connectOutcome: "pending" | "reject" | "success" = "pending";

const realWagmi = await import("wagmi");
const realSonner = await import("sonner");

const wagmi = stubModule(realWagmi, () => ({
  useConnection: () => ({
    isConnected: connected,
    address: connected ? ADDRESS : undefined,
    connector: connected ? { id: "metaMask", name: "MetaMask" } : undefined,
  }),
  useConnect: (options: MockConnectOptions = {}) => ({
    mutate: (variables: { connector: MockConnector }) => {
      connectCalls += 1;
      if (connectOutcome === "reject") {
        options.mutation?.onError?.(new Error("User rejected the request."), variables);
      } else if (connectOutcome === "success") {
        void options.mutation?.onSuccess?.(
          { accounts: ["0x00000000000000000000000000000000000000a1"] },
          variables,
        );
      } else {
        connectPending = true;
      }
    },
    isPending: connectPending,
  }),
  useConnectors: () => CONNECTORS,
  useSignMessage: () => ({
    signMessageAsync: () => Promise.resolve("0x"),
    mutateAsync: () => Promise.resolve("0x"),
  }),
}));

let toastErrors: string[] = [];

const sonner = stubModule(realSonner, () => ({
  toast: Object.assign(() => {}, realSonner.toast, {
    error: (message: string) => {
      toastErrors.push(message);
    },
    success: () => {},
  }),
}));

const realLink = await import("@/services/wallet/link");
const walletRuntime = await import("@/components/wallet-runtime");
const realLinkWallet = realLink.linkWalletWithSignature;
let linkCalls = 0;
let linkMode: "real" | "linked" = "real";

const link = stubModule(realLink, () => ({
  linkWalletWithSignature: async (...args: Parameters<typeof realLinkWallet>) => {
    linkCalls += 1;
    if (linkMode === "linked") return;
    await realLinkWallet(...args);
  },
}));

interface InjectedWallet {
  isMetaMask?: boolean;
  isCoinbaseWallet?: boolean;
  providers?: InjectedWallet[];
}

interface TestWindow {
  ethereum?: InjectedWallet | undefined;
  coinbaseWalletExtension?: unknown;
}

const testWindow = (): TestWindow => window as unknown as TestWindow;

let savedEthereum: InjectedWallet | undefined;
let hadEthereum = false;
let savedCoinbaseExtension: unknown;
let hadCoinbaseExtension = false;

function setEthereum(provider: InjectedWallet): void {
  testWindow().ethereum = provider;
}

const { ConnectWalletDialog } = await import("./connect-wallet-dialog");
const { useAuthStore } = await import("@/stores/use-auth-store");
const { useAppStore } = await import("@/stores/use-app-store");
const { cleanup, fireEvent, renderDom } = await import("../../test/render");

const INVALID_ERROR = "Enter a valid address (0x followed by 40 hex characters).";
const realFetch = globalThis.fetch;

function signInStore(): void {
  useAuthStore.setState({
    token: "session-token",
    isAuthenticated: true,
    isLoading: false,
    user: { userId: "user-1", provider: "google", avatarUrl: null, displayName: "Ada" },
    hasLinkedWallet: false,
    hasUnverifiedWallet: false,
  });
}

function signOutStore(): void {
  useAuthStore.setState({
    token: null,
    isAuthenticated: false,
    isLoading: false,
    user: null,
    hasLinkedWallet: false,
    hasUnverifiedWallet: false,
  });
}

interface FakePopup {
  readonly closed: boolean;
  close: () => void;
}

let popupClosed = false;
let openCalls: Array<{ url: string; target: string; features: string }> = [];

const fakePopup: FakePopup = {
  get closed() {
    return popupClosed;
  },
  close() {
    popupClosed = true;
  },
};

let savedOpen: typeof window.open | null = null;

function installPopup(blocked = false): void {
  openCalls = [];
  popupClosed = false;
  savedOpen = window.open;
  window.open = ((url?: string | URL, target?: string, features?: string): Window | null => {
    openCalls.push({ url: String(url), target: String(target), features: String(features) });
    return blocked ? null : (fakePopup as unknown as Window);
  }) as unknown as typeof window.open;
}

function postFromPopup(data: unknown, origin = window.location.origin): void {
  window.dispatchEvent(new window.MessageEvent("message", { data, origin }));
}

function stubAuthApi(): ReturnType<typeof stubFetch> {
  return stubFetch((url: string) => {
    if (url.endsWith("/auth/refresh")) {
      return jsonResponse({ accessToken: "popup-token", tokenType: "Bearer", expiresIn: 900 });
    }
    if (url.endsWith("/auth/me")) {
      return jsonResponse({
        userId: "user-1",
        provider: "google",
        avatarUrl: null,
        displayName: "Ada",
      });
    }
    if (url.endsWith("/wallets")) return jsonResponse([]);
    return jsonResponse({ error: `unexpected request: ${url}` }, 500);
  });
}

function LocationProbe() {
  const { pathname } = useLocation();
  return <p data-probe>{pathname}</p>;
}

interface DialogOptions {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function dialogUi({ open = true, onOpenChange = () => {} }: DialogOptions = {}) {
  return createElement(
    QueryClientProvider,
    { client: queryClient },
    createElement(
      MemoryRouter,
      { initialEntries: ["/"] },
      createElement(ConnectWalletDialog, { open, onOpenChange }),
      createElement(LocationProbe),
    ),
  );
}

function renderDialog(options: DialogOptions = {}) {
  return renderDom(dialogUi(options));
}

function WalletSheetHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Wallet
      </button>
      <ConnectWalletDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

function renderSheetHarness() {
  return renderDom(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(MemoryRouter, { initialEntries: ["/"] }, createElement(WalletSheetHarness)),
    ),
  );
}

const pathnameOf = (baseElement: HTMLElement): string =>
  baseElement.querySelector("[data-probe]")?.textContent ?? "";

// happy-dom has no `oninput`, so React 19 falls back to its earlier selection
// polyfill and only reads a changed value after focusin + keyup. The prototype
// setter is required because React patches `value` on the instance (tracker).
async function typeAddress(
  view: ReturnType<typeof renderDialog>,
  value: string,
): Promise<HTMLInputElement> {
  const input = view.getByLabelText("Wallet address") as HTMLInputElement;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input) as object, "value")?.set?.call(
    input,
    value,
  );
  fireEvent.focusIn(input);
  fireEvent.keyUp(input);
  fireEvent.change(input);
  await Promise.resolve();
  const form = input.closest("form");
  if (form === null) throw new Error("the address form did not render");
  fireEvent.submit(form);
  return input;
}

beforeAll(async () => {
  setViewport(120);
  const view = renderDom(dialogUi());
  await waitFor(() => {
    expect(view.getByRole("tab", { name: "MetaMask" })).not.toBeNull();
  });
  cleanup();
});

beforeEach(() => {
  reducedMotion.matches = false;
  setViewport(120);
  document.body.style.overflow = "";
  useAppStore.setState({ connectWalletOpen: {} });
  signInStore();
  toastErrors = [];
  linkCalls = 0;
  linkMode = "real";
  window.history.replaceState({}, "", "/");
  hadEthereum = Reflect.has(window, "ethereum");
  savedEthereum = testWindow().ethereum;
  Reflect.deleteProperty(window, "ethereum");
  hadCoinbaseExtension = Reflect.has(window, "coinbaseWalletExtension");
  savedCoinbaseExtension = testWindow().coinbaseWalletExtension;
  Reflect.deleteProperty(window, "coinbaseWalletExtension");
});

afterEach(() => {
  cleanup();
  restoreViewport();
  signOutStore();
  useAppStore.setState({ connectWalletOpen: {} });
  globalThis.fetch = realFetch;
  if (savedOpen !== null) window.open = savedOpen;
  savedOpen = null;
  connected = false;
  connectCalls = 0;
  connectPending = false;
  connectOutcome = "pending";
  if (hadEthereum) testWindow().ethereum = savedEthereum;
  else Reflect.deleteProperty(window, "ethereum");
  if (hadCoinbaseExtension) testWindow().coinbaseWalletExtension = savedCoinbaseExtension;
  else Reflect.deleteProperty(window, "coinbaseWalletExtension");
});

afterAll(() => {
  wagmi.restore();
  sonner.restore();
  link.restore();
  restoreGlobals();
  restoreDomGlobals();
});

describe("ConnectWalletDialog", () => {
  if (typeof document === "undefined") {
    test("fails loudly because the DOM is missing", () => {
      throw new Error(
        "ConnectWalletDialog tests need a DOM; test/setup did not install happy-dom. Fail instead of skipping.",
      );
    });
    return;
  }

  test("expanded keeps the centered split desktop dialog", () => {
    const view = renderDialog();
    const dialog = view.getByRole("dialog", { name: "Connect Wallet" });

    expect(dialog.dataset.layout).toBe("split");
    expect(dialog.querySelector('[data-wallet-layout="split"]')).not.toBeNull();
    expect(document.querySelector('[data-presentation="sheet"]')).toBeNull();
  });

  test("paints the shell and a panels skeleton while the panels chunk loads", async () => {
    const specifier = "./connect-wallet-dialog?panels-pending";
    const pendingDialog = (await import(specifier)) as typeof import("./connect-wallet-dialog");
    const view = renderDom(
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(
          MemoryRouter,
          { initialEntries: ["/"] },
          createElement(pendingDialog.ConnectWalletDialog, { open: true, onOpenChange: () => {} }),
        ),
      ),
    );

    expect(view.getByRole("dialog", { name: "Connect Wallet" })).not.toBeNull();
    const skeleton = view.baseElement.querySelector<HTMLElement>("[data-wallet-panels-loading]");
    expect(skeleton).not.toBeNull();
    expect(skeleton?.getAttribute("aria-busy")).toBe("true");
    expect(view.getByText("Loading wallet options")).not.toBeNull();
    expect(view.queryAllByRole("tab")).toHaveLength(0);

    await waitFor(() => {
      expect(view.getByRole("tab", { name: "MetaMask" })).not.toBeNull();
    });
    expect(view.baseElement.querySelector("[data-wallet-panels-loading]")).toBeNull();
  });

  test("the wallet mount paints a loading shell while the dialog chunk loads", async () => {
    const specifier = "./connect-wallet-loader?loading-shell";
    const loader = (await import(specifier)) as typeof import("./connect-wallet-loader");
    const key = loader.CONNECT_WALLET_KEYS.nav;
    useAppStore.getState().openConnectWallet(key);
    const view = renderDom(
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(
          MemoryRouter,
          { initialEntries: ["/"] },
          createElement(loader.ConnectWalletMount, { mountKey: key }),
        ),
      ),
    );

    const loading = view.baseElement.querySelector<HTMLElement>("[data-wallet-loading]");
    expect(loading).not.toBeNull();
    expect(loading?.getAttribute("aria-busy")).toBe("true");
    expect(view.getByText("Loading wallet connect")).not.toBeNull();

    await waitFor(() => {
      expect(view.getByRole("dialog", { name: "Connect Wallet" })).not.toBeNull();
    });
    expect(view.baseElement.querySelector("[data-wallet-loading]")).toBeNull();
  });

  test("option rows and the address fieldset paint visible with no stagger", () => {
    const view = renderDialog();
    const row = view.getByRole("tab", { name: "MetaMask" });
    const address = view.getByRole("group", { name: "Address" });

    for (const element of [row, address]) {
      expect(element.className).not.toContain("connect-option-enter");
      expect(element.className).not.toContain("state-enter");
      expect(element.className).not.toContain("opacity-0");
      expect(element.getAttribute("style")).toBeNull();
    }
  });

  test("is one named dialog with the grouped options and the explainer", () => {
    const view = renderDialog();

    const dialog = view.getByRole("dialog", { name: "Connect Wallet" });
    expect(view.getAllByRole("dialog")).toHaveLength(1);

    expect(view.getByLabelText("Wallet address")).not.toBeNull();
    expect(view.getByRole("tablist", { name: "Connect options" })).not.toBeNull();
    expect(view.getByRole("tab", { name: "MetaMask" })).not.toBeNull();
    expect(view.getByRole("tab", { name: "Coinbase Wallet" })).not.toBeNull();

    const explainer = view.getByRole("complementary", { name: "About wallets" });
    expect(explainer.textContent).toContain("Connect a wallet to trade");
    expect(explainer.textContent).toContain("Your wallet holds your funds and signs your orders.");
    expect(explainer.textContent).toContain(
      "We only read the public address and cannot move your funds; proving ownership is a free signature, not a transaction.",
    );
    expect(explainer.textContent).toContain("Sign in to keep your data");
    expect(explainer.textContent).toContain(
      "Google or GitHub keeps your settings, alerts and layout on your account.",
    );
    expect(explainer.textContent).toContain(
      "It is not a wallet: it cannot hold funds, sign orders, or move anything onchain.",
    );

    // The explainer is its own column, never nested in the address form.
    expect(explainer.closest("form")).toBeNull();
    // One explicit body only: the primitive must not auto-wrap a second one.
    expect(dialog.querySelectorAll('[data-slot="dialog-body"]')).toHaveLength(1);
  });

  test("nothing selected yet shows the explainer in the detail pane", () => {
    const view = renderDialog();

    const pane = view.getByRole("region", { name: "Selection details" });
    expect(pane.getAttribute("aria-live")).toBe("polite");
    expect(pane.textContent).toContain("Connect a wallet to trade");
    expect(view.queryAllByRole("tab", { selected: true })).toHaveLength(0);
    expect(view.getByRole("group", { name: "Address" })).not.toBeNull();
  });

  test("the right column separates the wallet and account explainers", () => {
    const view = renderDialog();
    const walletBlock = view.getByRole("region", { name: "Connect a wallet to trade" });
    const accountBlock = view.getByRole("region", { name: "Sign in to keep your data" });

    expect(walletBlock.textContent).toContain("Get a wallet");
    expect(walletBlock.textContent).toContain("cannot move your funds");
    expect(walletBlock.textContent).not.toMatch(/settings|alerts|layout/i);

    expect(accountBlock.querySelector("a")).toBeNull();
    expect(accountBlock.textContent).toContain("It is not a wallet");
    expect(accountBlock.textContent).toContain("cannot hold funds");
    expect(accountBlock.textContent).not.toContain("Get a wallet");

    const headings = view
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent);
    expect(headings).toContain("Connect a wallet to trade");
    expect(headings).toContain("Sign in to keep your data");
  });

  test("signed out shows the grouped options with every control enabled", () => {
    signOutStore();
    const view = renderDialog();

    expect(view.getByText("Popular")).not.toBeNull();
    expect(view.getByText("Social")).not.toBeNull();
    expect(view.getByRole("group", { name: "Address" })).not.toBeNull();

    for (const name of [
      "Continue with Google",
      "Continue with GitHub",
      "MetaMask",
      "Coinbase Wallet",
    ]) {
      expect((view.getByRole("tab", { name }) as HTMLButtonElement).disabled).toBe(false);
    }

    expect((view.getByRole("button", { name: "View address" }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    expect((view.getByLabelText("Wallet address") as HTMLInputElement).disabled).toBe(false);
  });

  test("the sign-in gate copy is gone from the signed-out dialog", () => {
    signOutStore();
    const view = renderDialog();

    expect(view.queryByText("Sign in to link a wallet")).toBeNull();
    expect(view.getByRole("dialog").textContent).not.toContain("Sign in to link");
    expect(view.getByRole("tab", { name: "MetaMask" })).not.toBeNull();
    expect(view.getByLabelText("Wallet address")).not.toBeNull();
  });

  test("signed in replaces only the Social group and leaves the rest in place", () => {
    const view = renderDialog();

    expect(view.getByRole("tab", { name: "MetaMask" })).not.toBeNull();
    expect(view.getByRole("tab", { name: "Coinbase Wallet" })).not.toBeNull();
    expect(view.queryByRole("tab", { name: "Continue with Google" })).toBeNull();
    expect(view.queryByRole("tab", { name: "Continue with GitHub" })).toBeNull();
    expect(view.getByText("Ada")).not.toBeNull();
    expect(view.getByRole("button", { name: "Sign out" })).not.toBeNull();
    expect(view.getByLabelText("Wallet address")).not.toBeNull();

    const tablist = view.getByRole("tablist", { name: "Connect options" });
    const signOut = view.getByRole("button", { name: "Sign out" });
    const address = view.getByLabelText("Wallet address");
    expect(
      tablist.compareDocumentPosition(signOut) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      signOut.compareDocumentPosition(address) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  test("invalid input shows the exact error, marks the field and does not navigate", async () => {
    const onOpenChange = mock(() => {});
    const view = renderDialog({ onOpenChange });

    const input = await typeAddress(view, "0xnot-an-address");

    expect(view.getByRole("alert").textContent).toBe(INVALID_ERROR);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(pathnameOf(view.baseElement)).toBe("/");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  test("a valid address works signed out and opens the whale route", async () => {
    signOutStore();
    const onOpenChange = mock(() => {});
    const view = renderDialog({ onOpenChange });

    await typeAddress(view, `  ${ADDRESS}  `);

    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await waitFor(() => {
      expect(pathnameOf(view.baseElement)).toBe(`/whales/${ADDRESS}`);
    });
  });

  test("a connection that flips false to true auto-closes the open dialog", () => {
    const onOpenChange = mock(() => {});
    const view = renderDialog({ onOpenChange });
    expect(onOpenChange).not.toHaveBeenCalled();

    connected = true;
    view.rerender(dialogUi({ onOpenChange }));

    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  test("mounting already connected does not auto-close", () => {
    connected = true;
    const onOpenChange = mock(() => {});

    renderDialog({ onOpenChange });

    expect(onOpenChange).not.toHaveBeenCalled();
  });

  test("the Get a wallet link opens in a new tab without a referrer", () => {
    const view = renderDialog();

    const getWallet = view.getByRole("link", { name: "Get a wallet" });
    expect(getWallet.getAttribute("href")).toBe("https://ethereum.org/en/wallets/find-wallet/");
    expect(getWallet.getAttribute("target")).toBe("_blank");
    expect(getWallet.getAttribute("rel")).toBe("noreferrer");
  });

  test("a missing MetaMask extension shows the install panel and never calls connect", async () => {
    const view = renderDialog();

    fireEvent.click(view.getByRole("tab", { name: "MetaMask" }));

    await view.findByText("MetaMask isn't installed");
    expect(view.getByText("Install the MetaMask extension, then try again.")).not.toBeNull();

    const install = view.getByRole("button", { name: "Install MetaMask" });
    expect(install.getAttribute("href")).toBe("https://metamask.io/download/");
    expect(install.getAttribute("target")).toBe("_blank");
    expect(install.getAttribute("rel")).toBe("noreferrer");
    expect(connectCalls).toBe(0);
  });

  test("a missing Coinbase extension shows its install panel", async () => {
    const view = renderDialog();

    fireEvent.click(view.getByRole("tab", { name: "Coinbase Wallet" }));

    await view.findByText("Coinbase Wallet isn't installed");
    expect(view.getByText("Install the Coinbase Wallet extension, then try again.")).not.toBeNull();

    const install = view.getByRole("button", { name: "Install Coinbase Wallet" });
    expect(install.getAttribute("href")).toBe("https://www.coinbase.com/wallet/downloads");
    expect(install.getAttribute("target")).toBe("_blank");
    expect(install.getAttribute("rel")).toBe("noreferrer");
    expect(connectCalls).toBe(0);
  });

  test("a wallet row selects and shows the opening pane, and Retry re-invokes", async () => {
    setEthereum({ isMetaMask: true });
    const view = renderDialog();

    fireEvent.click(view.getByRole("tab", { name: "MetaMask" }));

    await view.findByText("Opening MetaMask…");
    expect(view.getByText("Confirm connection in the extension.")).not.toBeNull();
    expect(view.getByRole("tab", { name: "MetaMask" }).getAttribute("aria-selected")).toBe("true");
    expect(view.getByRole("region", { name: "Selection details" }).getAttribute("aria-live")).toBe(
      "polite",
    );
    expect(connectCalls).toBe(1);

    const consoleError = spyOn(console, "error").mockImplementation(() => {});
    try {
      connectOutcome = "reject";
      fireEvent.click(view.getByRole("button", { name: "Retry" }));

      await view.findByText("Couldn't connect to MetaMask");
      expect(connectCalls).toBe(2);
    } finally {
      consoleError.mockRestore();
    }
  });

  test("a rejected connection shows a friendly error", async () => {
    setEthereum({ isMetaMask: true });
    connectOutcome = "reject";
    const consoleError = spyOn(console, "error").mockImplementation(() => {});

    try {
      const view = renderDialog();

      fireEvent.click(view.getByRole("tab", { name: "MetaMask" }));

      await view.findByText("Couldn't connect to MetaMask");
      expect(view.getByText("Check the extension and try again.")).not.toBeNull();
      expect(view.getByRole("button", { name: "Retry" })).not.toBeNull();
      expect(connectCalls).toBe(1);
    } finally {
      consoleError.mockRestore();
    }
  });

  test("a social row selects and shows the sign-in pane", async () => {
    signOutStore();
    installPopup();
    const view = renderDialog();

    fireEvent.click(view.getByRole("tab", { name: "Continue with Google" }));

    await view.findByText("Opening Google…");
    expect(
      view.getByText("The sign-in window is open. This dialog stays right here."),
    ).not.toBeNull();
    expect(view.getByRole("button", { name: "Retry" })).not.toBeNull();
    expect(view.getByRole("button", { name: "Cancel" })).not.toBeNull();
    expect(
      view.getByRole("tab", { name: "Continue with Google" }).getAttribute("aria-selected"),
    ).toBe("true");
    expect(openCalls).toHaveLength(1);
  });

  test("a blocked popup offers the new-tab fallback in the detail pane", async () => {
    signOutStore();
    installPopup(true);
    const view = renderDialog();

    fireEvent.click(view.getByRole("tab", { name: "Continue with Google" }));

    await view.findByText("Your browser blocked the sign-in window.");
    const fallback = view.getByRole("button", { name: "Open Google sign-in in a new tab" });
    expect(fallback.getAttribute("href")).toBe("/api/auth/google/login");
    expect(fallback.getAttribute("target")).toBe("_blank");
    expect(openCalls).toHaveLength(1);
    expect(openCalls[0]?.url).toBe("/api/auth/google/login");
    expect(openCalls[0]?.target).toBe("0xsignal-auth");
  });

  test("auth:ok advances the pane and shows the account", async () => {
    signOutStore();
    installPopup();
    stubAuthApi();
    const view = renderDialog();

    fireEvent.click(view.getByRole("tab", { name: "Continue with Google" }));

    await view.findByText("Opening Google…");
    postFromPopup({ type: "auth:ok" });

    await view.findByText("Signing you in…");
    await act(async () => {
      signInStore();
    });

    await waitFor(() => {
      expect(view.getAllByText("Signed in with Google").length).toBeGreaterThan(0);
    });
    expect(view.queryByRole("tab", { name: "Continue with Google" })).toBeNull();
    expect(view.getByRole("tab", { name: "MetaMask" })).not.toBeNull();
    expect(view.getAllByText("Ada").length).toBeGreaterThan(0);
  });

  test("auth:error drives the detail pane and keeps the wallet options", async () => {
    signOutStore();
    installPopup();
    const view = renderDialog();

    fireEvent.click(view.getByRole("tab", { name: "Continue with GitHub" }));

    await view.findByText("Opening GitHub…");
    postFromPopup({ type: "auth:error", message: "Access denied by GitHub." });

    await view.findByText("Access denied by GitHub.");
    expect(view.getByRole("button", { name: "Retry" })).not.toBeNull();
    expect(view.getByRole("tab", { name: "Continue with Google" })).not.toBeNull();
    expect(view.getByRole("tab", { name: "MetaMask" })).not.toBeNull();
  });

  test("connecting a wallet while signed out keeps the dialog open with the pending notice", async () => {
    signOutStore();
    setEthereum({ isMetaMask: true });
    connectOutcome = "success";
    const onOpenChange = mock(() => {});
    const view = renderDialog({ onOpenChange });

    fireEvent.click(view.getByRole("tab", { name: "MetaMask" }));

    await view.findByText("Wallet connected. Sign in to link it to your account.");
    expect(view.getByRole("button", { name: "Sign in with Google" })).not.toBeNull();
    expect(view.getByRole("button", { name: "Sign in with GitHub" })).not.toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();

    connected = true;
    view.rerender(dialogUi({ onOpenChange }));

    expect(onOpenChange).not.toHaveBeenCalled();
    expect(view.getByRole("dialog", { name: "Connect Wallet" })).not.toBeNull();
    const pane = view.getByRole("region", { name: "Selection details" });
    expect(pane.textContent).toContain("Not linked to your account");
    expect(view.getByRole("tab", { name: "MetaMask" })).not.toBeNull();
    expect(connectCalls).toBe(1);
  });

  test("signing in while a wallet is pending links it exactly once", async () => {
    signOutStore();
    setEthereum({ isMetaMask: true });
    connectOutcome = "success";
    stubFetch(() => jsonResponse([]));
    const view = renderDialog();

    fireEvent.click(view.getByRole("tab", { name: "MetaMask" }));
    await view.findByText("Wallet connected. Sign in to link it to your account.");
    expect(linkCalls).toBe(1);

    linkMode = "linked";
    await act(async () => {
      signInStore();
    });

    await waitFor(() => {
      expect(linkCalls).toBe(2);
    });
    expect(view.queryByRole("tab", { name: "Continue with Google" })).toBeNull();
    expect(view.getAllByText("Ada").length).toBeGreaterThan(0);

    await act(async () => {
      signOutStore();
      signInStore();
    });
    expect(linkCalls).toBe(2);
  });

  test("signing out while a wallet is connected keeps it shown and marks it not linked", async () => {
    signInStore();
    useAuthStore.setState({ hasLinkedWallet: true });
    connected = true;
    stubFetch(() => jsonResponse({}));
    const view = renderDialog();

    expect(view.getByText("Linked to your account")).not.toBeNull();
    expect(view.getByText("0x0000…00a1")).not.toBeNull();

    fireEvent.click(view.getByRole("button", { name: "Sign out" }));

    await view.findByText("Not linked to your account");
    expect(view.getByText("0x0000…00a1")).not.toBeNull();
    expect(view.getByRole("tab", { name: "Continue with Google" })).not.toBeNull();
    expect(view.getByRole("tab", { name: "MetaMask" })).not.toBeNull();
  });

  describe("compact viewport", () => {
    beforeEach(() => {
      setViewport(30);
    });

    test("medium viewport keeps the same full sheet", () => {
      setViewport(56);
      const view = renderDialog();
      const sheet = view.getByRole("dialog", { name: "Connect Wallet" });

      expect(sheet.dataset.presentation).toBe("sheet");
      expect(sheet.dataset.detent).toBe("large");
    });

    test("preloaded mounts open the sheet and tabs synchronously on every mount", async () => {
      const specifier = "./connect-wallet-loader?preloaded-sheet";
      const loader = (await import(specifier)) as typeof import("./connect-wallet-loader");
      const key = loader.CONNECT_WALLET_KEYS.nav;
      const runtimeStub = stubModule(walletRuntime, () => ({
        requestWalletRuntime: () => {},
      }));
      try {
        loader.warmConnectDialog();
        await act(async () => {
          await new Promise((resolve) => {
            setTimeout(resolve, 0);
          });
        });
      } finally {
        runtimeStub.restore();
      }
      const mount = () => {
        useAppStore.getState().openConnectWallet(key);
        return renderDom(
          createElement(
            QueryClientProvider,
            { client: queryClient },
            createElement(
              MemoryRouter,
              { initialEntries: ["/"] },
              createElement(loader.ConnectWalletMount, { mountKey: key }),
            ),
          ),
        );
      };

      const first = mount();

      expect(first.baseElement.querySelector("[data-wallet-loading]")).toBeNull();
      expect(first.queryByText("Loading wallet connect")).toBeNull();
      expect(first.baseElement.querySelector("[data-wallet-panels-loading]")).toBeNull();
      expect(first.getByRole("dialog", { name: "Connect Wallet" }).dataset.presentation).toBe(
        "sheet",
      );
      expect(first.getByRole("tab", { name: "MetaMask" })).not.toBeNull();

      first.unmount();
      useAppStore.setState({ connectWalletOpen: {} });
      const second = mount();

      expect(second.queryByText("Loading wallet connect")).toBeNull();
      expect(second.baseElement.querySelector("[data-wallet-panels-loading]")).toBeNull();
      expect(second.getByRole("tab", { name: "MetaMask" })).not.toBeNull();
    });

    test("renders one sheet and no desktop dialog frame", () => {
      signOutStore();
      const view = renderDialog();
      const sheet = view.getByRole("dialog", { name: "Connect Wallet" });

      expect(view.getAllByRole("dialog")).toHaveLength(1);
      expect(sheet.dataset.presentation).toBe("sheet");
      expect(sheet.dataset.detent).toBe("large");
      expect(sheet.dataset.sheet).toBe("wallet-connect");
      expect(sheet.getAttribute("aria-modal")).toBe("true");
      expect(document.querySelector('[data-slot="dialog-content"]')).toBeNull();
      expect(document.querySelectorAll('[data-role="overlay"]')).toHaveLength(1);

      expect(view.getByText("Popular")).not.toBeNull();
      expect(view.getByText("Social")).not.toBeNull();
      expect(view.getByRole("group", { name: "Address" })).not.toBeNull();
      expect(view.getByRole("complementary", { name: "About wallets" })).not.toBeNull();
      expect(sheet.querySelector('[data-wallet-layout="stacked"]')).not.toBeNull();
      expect(sheet.querySelector('[data-wallet-layout="split"]')).toBeNull();
    });

    test("locks the body and scrolls inside the sheet body", () => {
      reducedMotion.matches = true;
      const view = renderDialog();
      const sheet = view.getByRole("dialog", { name: "Connect Wallet" });

      expect(document.body.style.overflow).toBe("hidden");
      expect(sheet.className).toContain("motion-safe:fade-in-0");
      expect(sheet.dataset.reducedMotion).toBe("true");

      const scroller = sheet.querySelector<HTMLElement>("[data-sheet-body]");
      expect(scroller).not.toBeNull();
      expect(scroller?.contains(view.getByText("Popular"))).toBe(true);
      expect(scroller?.contains(sheet.querySelector("[data-sheet-header]"))).toBe(false);

      view.unmount();
      expect(document.body.style.overflow).toBe("");
    });

    test("returns focus to the Wallet slot trigger when closed", () => {
      const view = renderSheetHarness();
      const trigger = view.getByRole("button", { name: "Wallet" });
      trigger.focus();
      fireEvent.click(trigger);

      const sheet = view.getByRole("dialog", { name: "Connect Wallet" });
      expect(sheet.contains(document.activeElement)).toBe(true);
      expect(sheet.querySelector("[data-sheet-drag-handle]")).not.toBeNull();
      expect(within(sheet).queryByRole("button", { name: "Close" })).toBeNull();
      expect(sheet.querySelector('[data-slot="sheet-header-close"]')).toBeNull();

      fireEvent.keyDown(sheet, { key: "Escape" });

      expect(view.queryByRole("dialog")).toBeNull();
      expect(document.activeElement).toBe(trigger);
    });

    test("Escape closes the sheet", () => {
      const onOpenChange = mock(() => {});
      const view = renderDialog({ onOpenChange });
      const sheet = view.getByRole("dialog", { name: "Connect Wallet" });

      fireEvent.keyDown(sheet, { key: "Escape" });

      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    test("keeps the wallet connect action path inside the sheet", async () => {
      setEthereum({ isMetaMask: true });
      const view = renderDialog();

      fireEvent.click(view.getByRole("tab", { name: "MetaMask" }));

      await view.findByText("Opening MetaMask…");
      expect(view.getByText("Confirm connection in the extension.")).not.toBeNull();
      expect(connectCalls).toBe(1);
      expect(view.getByRole("dialog", { name: "Connect Wallet" }).dataset.presentation).toBe(
        "sheet",
      );
    });

    test("the address path closes the sheet and opens the whale route", async () => {
      signOutStore();
      const onOpenChange = mock(() => {});
      const view = renderDialog({ onOpenChange });

      await typeAddress(view, `  ${ADDRESS}  `);

      expect(onOpenChange).toHaveBeenCalledWith(false);
      await waitFor(() => {
        expect(pathnameOf(view.baseElement)).toBe(`/whales/${ADDRESS}`);
      });
    });
  });
});
