/// <reference types="bun-types" />
import "../../test/setup";
import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router";
import { toast } from "sonner";
import { cleanup, fireEvent, renderDom } from "../../test/render";
import { ConnectWalletAction } from "@/components/user-nav";
import { AppHeader } from "@/layouts/main-layout";
import { useLayoutStore } from "@/stores/use-layout-store";

const noop = (): void => {};

const mount = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderDom(
    createElement(
      QueryClientProvider,
      { client },
      createElement(MemoryRouter, { initialEntries: ["/"] }, createElement(AppHeader)),
    ),
  );
};

afterEach(() => {
  cleanup();
  useLayoutStore.setState({ items: [] });
});

describe("header actions", () => {
  test("keeps Bell, standalone Reset and Settings always mounted", () => {
    const view = mount();

    view.getByRole("button", { name: "Alerts" });
    const reset = view.getByRole("button", { name: "Reset layout" });
    expect(reset.dataset.shape).toBe("circle");
    expect(reset.getAttribute("aria-haspopup")).toBeNull();
    expect(reset.closest('[role="menu"]')).toBeNull();
    expect(view.getByRole("button", { name: "Settings" }).dataset.shape).toBe("circle");
  });

  test("gives Reset and Settings the same tooltip trigger as Bell", () => {
    const view = mount();

    for (const name of ["Alerts", "Reset layout", "Settings"]) {
      expect(view.getByRole("button", { name }).dataset.slot).toBe("tooltip-trigger");
    }
  });

  test("exposes no overflow trigger or menu in the header", () => {
    const view = mount();

    expect(view.queryByRole("button", { name: "More actions" })).toBeNull();
    expect(view.queryByRole("button", { name: "More" })).toBeNull();
    expect(view.queryAllByRole("menuitem")).toHaveLength(0);
  });

  test("the standalone reset restores the page layout", () => {
    const view = mount();
    useLayoutStore.setState({ items: [] });
    const success = spyOn(toast, "success");

    fireEvent.click(view.getByRole("button", { name: "Reset layout" }));

    expect(success).toHaveBeenCalledWith("Page layout reset");
    expect(useLayoutStore.getState().items.length).toBeGreaterThan(0);

    success.mockRestore();
  });

  test("the standalone reset takes keyboard focus", async () => {
    const view = mount();
    const reset = view.getByRole("button", { name: "Reset layout" });

    await act(async () => {
      reset.focus();
    });

    expect(document.activeElement).toBe(reset);
  });

  test("the wallet action is the header's only accent control", () => {
    const view = renderDom(createElement(ConnectWalletAction, { onConnect: noop, onWarm: noop }));
    const action = view.getByRole("button", { name: "Connect Wallet" });

    expect(action.dataset.semanticFill).toBe("");
    expect(action.className).toContain("h-(--header-control-h)");
    expect(action.className).toContain("min-w-(--header-cta-w)");
    expect(action.className).toContain("px-3");
    expect(action.className).toContain("rounded-(--header-r-inner)");
    expect(action.className).not.toContain("rounded-[18px]");
    expect(action.className).toContain("text-[0.75rem]!");
  });

  test("the wordmark stays in the header on narrow viewports", () => {
    const view = mount();
    const wordmark = view.getByText("0xsignal");

    expect(wordmark.closest("header")).not.toBeNull();
    expect(wordmark.closest("[class*='max-md:hidden']")).toBeNull();
  });
});
