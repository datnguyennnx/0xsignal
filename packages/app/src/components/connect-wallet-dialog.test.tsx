/// <reference types="bun-types" />
import "../../test/setup";
import { afterAll, afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import { Window } from "happy-dom";
import { createElement } from "react";
import { MemoryRouter, useLocation } from "react-router";
import { waitFor } from "@testing-library/react";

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

const CONNECTORS = [
  { id: "metaMask", name: "MetaMask" },
  { id: "coinbaseWallet", name: "Coinbase Wallet" },
];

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
  };
}

let connectCalls = 0;
let connectPending = false;
let connectOutcome: "pending" | "reject" = "pending";

const realWagmi = await import("wagmi");
const realSonner = await import("sonner");

const wagmi = stubModule(realWagmi, () => ({
  useConnection: () => ({ isConnected: connected }),
  useConnect: (options: MockConnectOptions = {}) => ({
    mutate: (variables: { connector: MockConnector }) => {
      connectCalls += 1;
      if (connectOutcome === "reject") {
        options.mutation?.onError?.(new Error("User rejected the request."), variables);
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

const sonner = stubModule(realSonner, () => ({
  toast: Object.assign(() => {}, realSonner.toast, {
    error: () => {},
    success: () => {},
  }),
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
const { cleanup, fireEvent, renderDom } = await import("../../test/render");

const ADDRESS = "0x00000000000000000000000000000000000000a1";
const INVALID_ERROR = "Enter a valid address (0x followed by 40 hex characters).";

function LocationProbe() {
  const { pathname } = useLocation();
  return <p data-probe>{pathname}</p>;
}

interface DialogOptions {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

function dialogUi({ open = true, onOpenChange = () => {} }: DialogOptions = {}) {
  return createElement(
    MemoryRouter,
    { initialEntries: ["/"] },
    createElement(ConnectWalletDialog, { open, onOpenChange }),
    createElement(LocationProbe),
  );
}

function renderDialog(options: DialogOptions = {}) {
  return renderDom(dialogUi(options));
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

beforeEach(() => {
  hadEthereum = Reflect.has(window, "ethereum");
  savedEthereum = testWindow().ethereum;
  Reflect.deleteProperty(window, "ethereum");
  hadCoinbaseExtension = Reflect.has(window, "coinbaseWalletExtension");
  savedCoinbaseExtension = testWindow().coinbaseWalletExtension;
  Reflect.deleteProperty(window, "coinbaseWalletExtension");
});

afterEach(() => {
  cleanup();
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

  test("is one named dialog with the two panels and the approved copy", () => {
    const view = renderDialog();

    const dialog = view.getByRole("dialog", { name: "Connect Wallet" });
    expect(view.getAllByRole("dialog")).toHaveLength(1);

    expect(view.getByLabelText("Wallet address")).not.toBeNull();
    expect(view.getByRole("button", { name: "MetaMask" })).not.toBeNull();
    expect(view.getByRole("button", { name: "Coinbase Wallet" })).not.toBeNull();
    expect(view.getByRole("button", { name: "Close" })).not.toBeNull();

    const explainer = view.getByRole("complementary", { name: "About wallets" });
    expect(explainer.textContent).toContain("What is a wallet?");
    expect(explainer.textContent).toContain("Your onchain account");
    expect(explainer.textContent).toContain(
      "We read your public address. We can't move your funds.",
    );
    expect(explainer.textContent).toContain("A free signature, not a transaction");
    expect(explainer.textContent).toContain(
      "Sign a message to prove it's yours. No gas, no transaction.",
    );

    // The explainer is its own column, never nested in the address form.
    expect(explainer.closest("form")).toBeNull();
    // One explicit body only: the primitive must not auto-wrap a second one.
    expect(dialog.querySelectorAll('[data-slot="dialog-body"]')).toHaveLength(1);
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

  test("a valid address closes the dialog and opens the whale route", async () => {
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

    fireEvent.click(view.getByRole("button", { name: "MetaMask" }));

    await view.findByText("MetaMask isn't installed");
    expect(view.getByText("Install the MetaMask extension, then try again.")).not.toBeNull();

    const install = view.getByRole("link", { name: "Install MetaMask" });
    expect(install.getAttribute("href")).toBe("https://metamask.io/download/");
    expect(install.getAttribute("target")).toBe("_blank");
    expect(install.getAttribute("rel")).toBe("noreferrer");
    expect(connectCalls).toBe(0);
  });

  test("a missing Coinbase extension shows its install panel", async () => {
    const view = renderDialog();

    fireEvent.click(view.getByRole("button", { name: "Coinbase Wallet" }));

    await view.findByText("Coinbase Wallet isn't installed");
    expect(view.getByText("Install the Coinbase Wallet extension, then try again.")).not.toBeNull();

    const install = view.getByRole("link", { name: "Install Coinbase Wallet" });
    expect(install.getAttribute("href")).toBe("https://www.coinbase.com/wallet/downloads");
    expect(install.getAttribute("target")).toBe("_blank");
    expect(install.getAttribute("rel")).toBe("noreferrer");
    expect(connectCalls).toBe(0);
  });

  test("a pending installed connection shows the extension prompt", async () => {
    setEthereum({ isMetaMask: true });
    const view = renderDialog();

    fireEvent.click(view.getByRole("button", { name: "MetaMask" }));

    await view.findByText("Opening MetaMask…");
    expect(view.getByText("Confirm in the MetaMask extension.")).not.toBeNull();
    expect(view.getByRole("status").getAttribute("aria-live")).toBe("polite");
    expect(connectCalls).toBe(1);
  });

  test("a rejected connection shows a friendly error", async () => {
    setEthereum({ isMetaMask: true });
    connectOutcome = "reject";
    const consoleError = spyOn(console, "error").mockImplementation(() => {});

    try {
      const view = renderDialog();

      fireEvent.click(view.getByRole("button", { name: "MetaMask" }));

      await view.findByText("Couldn't connect to MetaMask");
      expect(view.getByText("Try again from the wallet list.")).not.toBeNull();
      expect(connectCalls).toBe(1);
    } finally {
      consoleError.mockRestore();
    }
  });
});
