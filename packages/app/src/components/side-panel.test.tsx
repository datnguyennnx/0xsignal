/// <reference types="bun-types" />
import "../../test/setup";
import { afterEach, describe, expect, test } from "bun:test";

import { act } from "@testing-library/react";
import { cleanup, fireEvent, renderDom } from "../../test/render";
import {
  SidePanelProvider,
  SidePanelRegion,
  type SidePanelRegistry,
} from "@/components/side-panel";

const ORIGINAL_INNER_WIDTH = Object.getOwnPropertyDescriptor(window, "innerWidth");

const setViewportWidth = (width: number): void => {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: width });
};

const restoreViewport = (): void => {
  if (ORIGINAL_INNER_WIDTH === undefined) Reflect.deleteProperty(window, "innerWidth");
  else Object.defineProperty(window, "innerWidth", ORIGINAL_INNER_WIDTH);
};

function PanelContent({ id }: { id: string }) {
  return (
    <div data-testid="panel-content" data-panel-id={id}>
      <button type="button">Panel action</button>
    </div>
  );
}

function EmptyPanel({ id }: { id: string }) {
  return <div data-testid="panel-content" data-panel-id={id} />;
}

const REGISTRY: SidePanelRegistry = {
  pane: { component: PanelContent, title: "Demo panel" },
  empty: { component: EmptyPanel, title: "Empty panel" },
  sheet: { component: PanelContent, title: "Sheet panel", mobilePresentation: "sheet" },
};

function regionTree(kind: string, onClose: () => void) {
  return (
    <SidePanelProvider registry={REGISTRY} descriptor={{ kind, id: "demo-1" }} onClose={onClose}>
      <SidePanelRegion />
    </SidePanelProvider>
  );
}

function mountRegion(kind: string, onClose: () => void) {
  return renderDom(regionTree(kind, onClose));
}

afterEach(() => {
  cleanup();
  restoreViewport();
});

describe("side panel close control", () => {
  test("desktop pane renders a tokenized hit-area Close panel control that calls onClose", () => {
    setViewportWidth(1280);
    let closes = 0;
    const view = mountRegion("pane", () => {
      closes += 1;
    });

    const close = view.getByRole("button", { name: "Close panel" });
    expect(close.getAttribute("type")).toBe("button");
    expect(close.className).toContain("hit-area");
    expect(close.className).toContain("size-(--icon-btn)");
    expect(close.className).toContain("focus-ring");
    expect(close.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");

    fireEvent.click(close);

    expect(closes).toBe(1);
  });

  test("desktop initial focus skips Close when the panel has another focusable, Escape still closes", () => {
    setViewportWidth(1280);
    let closes = 0;
    const view = mountRegion("pane", () => {
      closes += 1;
    });
    const action = view.getByRole("button", { name: "Panel action" });

    expect(document.activeElement).toBe(action);
    expect(document.activeElement).not.toBe(view.getByRole("button", { name: "Close panel" }));

    fireEvent.keyDown(document, { key: "Escape" });

    expect(closes).toBe(1);
  });

  test("desktop initial focus rests on the region, never Close, when no content focusable exists yet", () => {
    setViewportWidth(1280);
    const view = mountRegion("empty", () => {});
    const region = view.container.querySelector<HTMLElement>('[data-slot="side-panel-region"]');
    const close = view.getByRole("button", { name: "Close panel" });

    expect(region).not.toBeNull();
    expect(document.activeElement).toBe(region);
    expect(document.activeElement).not.toBe(close);
    expect(region?.getAttribute("tabindex")).toBe("-1");
    expect(close.tabIndex).toBe(0);
  });

  test("lazy content takes focus once it mounts while focus still rests on the region", async () => {
    setViewportWidth(1280);
    const view = mountRegion("empty", () => {});
    const region = view.container.querySelector<HTMLElement>('[data-slot="side-panel-region"]');
    expect(document.activeElement).toBe(region);

    await act(async () => {
      view.rerender(regionTree("pane", () => {}));
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
    });

    expect(document.activeElement).toBe(view.getByRole("button", { name: "Panel action" }));
  });

  test("mobile sheet presentation renders no Close panel control", () => {
    setViewportWidth(390);
    let closes = 0;
    const view = mountRegion("sheet", () => {
      closes += 1;
    });

    expect(view.queryByRole("button", { name: "Close panel" })).toBeNull();
    expect(document.querySelector("[data-side-panel-close]")).toBeNull();
    expect(document.querySelector('[data-presentation="sheet"]')).not.toBeNull();
    expect(closes).toBe(0);
  });

  test("mobile pane presentation (isSheet) renders no Close panel control", () => {
    setViewportWidth(390);
    const view = mountRegion("pane", () => {});

    expect(view.queryByRole("button", { name: "Close panel" })).toBeNull();
    expect(view.queryByTestId("panel-content")).not.toBeNull();
  });

  test("mobile pane traps Tab across the panel's focusables", () => {
    setViewportWidth(390);
    const registry: SidePanelRegistry = {
      trap: {
        title: "Trap panel",
        component: () => (
          <div>
            <button type="button">First action</button>
            <button type="button">Second action</button>
          </div>
        ),
      },
    };
    const view = renderDom(
      <SidePanelProvider
        registry={registry}
        descriptor={{ kind: "trap", id: "trap-1" }}
        onClose={() => {}}
      >
        <SidePanelRegion />
      </SidePanelProvider>,
    );
    const first = view.getByRole("button", { name: "First action" });
    const second = view.getByRole("button", { name: "Second action" });

    second.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(first);

    first.focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(second);
  });
});
