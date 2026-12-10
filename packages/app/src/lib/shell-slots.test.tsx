/// <reference types="bun-types" />
import "../../test/setup";
import { describe, expect, test } from "bun:test";
import { createElement } from "react";

import { installShellContributions } from "@/features/shell-contributions";
import { renderMarkup } from "../../test/render";

import { createShellSlotStore, shellSlots, type PanelSlot } from "./shell-slots";

const emptyPanel = (): PanelSlot => ({
  kind: "probe",
  title: "Probe",
  priority: 0,
  load: () => Promise.resolve({ default: () => null }),
});

describe("shell slots", () => {
  test("renders a registered header action", () => {
    const store = createShellSlotStore();
    store.registerHeaderAction({
      id: "probe",
      priority: 10,
      render: () => createElement("span", { "data-slot-probe": "" }, "registered"),
    });

    const markup = renderMarkup(
      createElement(
        "div",
        null,
        store
          .headerActions()
          .map((action) => createElement("span", { key: action.id }, action.render())),
      ),
    );

    expect(markup).toContain("registered");
  });

  test("orders panels by priority, then by registration", () => {
    const store = createShellSlotStore();
    store.registerPanel({ ...emptyPanel(), kind: "second", priority: 20 });
    store.registerPanel({ ...emptyPanel(), kind: "first", priority: 10 });
    store.registerPanel({ ...emptyPanel(), kind: "tie", priority: 20 });

    expect(store.panels().map((panel) => panel.kind)).toEqual(["first", "second", "tie"]);
  });

  test("the feature contributions fill the shell registry", () => {
    installShellContributions();

    expect(shellSlots.panels().map((panel) => panel.kind)).toEqual(["calendar-day", "coin"]);
    expect(shellSlots.accountBanner()?.label("0x1234567890")).toBe("0x1234…7890");
    expect(shellSlots.walletDialogDestination()?.path("0xabc")).toBe("/whales/0xabc");
    expect(shellSlots.headerActions().map((action) => action.id)).toEqual(["alerts"]);
  });
});
