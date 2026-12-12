/// <reference types="bun-types" />
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { fireEvent, type RenderResult } from "@testing-library/react";

import { OverlayHost } from "@/components/overlays/overlay-host";
import { resolveOverlayPresentation } from "@/components/overlays/overlay-policy";
import { OverlayProvider, useOverlay } from "@/components/overlays/overlay-provider";
import { createOverlayStack } from "@/components/overlays/overlay-stack";
import type {
  OverlayEntry,
  OverlayPresentation,
  OverlayRole,
} from "@/components/overlays/overlay-types";

import { cleanup, renderDom } from "../../test/render";

const CONTRACT_ROLES = [
  "form",
  "quick-picker",
  "search-picker",
  "destructive-confirm",
  "contextual-detail",
  "advanced-explorer",
  "quick-action",
  "simple-select",
  "tooltip",
  "wallet-connect",
] as const satisfies readonly OverlayRole[];

interface PolicyRow {
  readonly role: OverlayRole;
  readonly compact: OverlayPresentation;
  readonly medium: OverlayPresentation;
  readonly expanded: OverlayPresentation;
}

const POLICY_MATRIX: readonly PolicyRow[] = [
  { role: "form", compact: "sheet", medium: "sheet", expanded: "dialog" },
  { role: "quick-picker", compact: "action-sheet", medium: "action-sheet", expanded: "popover" },
  { role: "search-picker", compact: "full-sheet", medium: "full-sheet", expanded: "dialog" },
  {
    role: "destructive-confirm",
    compact: "alert-dialog",
    medium: "alert-dialog",
    expanded: "alert-dialog",
  },
  {
    role: "contextual-detail",
    compact: "full-sheet",
    medium: "full-sheet",
    expanded: "route",
  },
  {
    role: "advanced-explorer",
    compact: "full-sheet",
    medium: "full-sheet",
    expanded: "dialog",
  },
  { role: "quick-action", compact: "action-sheet", medium: "action-sheet", expanded: "popover" },
  {
    role: "simple-select",
    compact: "native-select",
    medium: "native-select",
    expanded: "native-select",
  },
  { role: "tooltip", compact: "inline", medium: "inline", expanded: "inline" },
  { role: "wallet-connect", compact: "full-sheet", medium: "full-sheet", expanded: "dialog" },
];

const stackEntry = (id: string, overrides: Partial<OverlayEntry> = {}): OverlayEntry => ({
  id,
  role: "form",
  presentation: "dialog",
  ...overrides,
});

describe("createOverlayStack", () => {
  test("open returns the entry id and stacks entries in LIFO order", () => {
    const stack = createOverlayStack();

    expect(stack.open(stackEntry("a"))).toBe("a");
    expect(stack.open(stackEntry("b"))).toBe("b");
    expect(stack.open(stackEntry("c"))).toBe("c");

    expect(stack.getSnapshot().map((entry) => entry.id)).toEqual(["a", "b", "c"]);
  });

  test("reopening an existing id replaces it in place instead of duplicating", () => {
    // Contract rule: an id is unique in the stack; reopening it updates the entry where it sits.
    const stack = createOverlayStack();
    stack.open(stackEntry("a"));
    stack.open(stackEntry("b"));
    stack.open(stackEntry("a", { presentation: "popover" }));

    const snapshot = stack.getSnapshot();
    expect(snapshot.map((entry) => entry.id)).toEqual(["a", "b"]);
    expect(snapshot[0]?.presentation).toBe("popover");
  });

  test("a child nests under its parent and closeTop closes only the child", () => {
    const stack = createOverlayStack();
    stack.open(stackEntry("a"));
    stack.open(stackEntry("b", { parentId: "a" }));

    expect(stack.getSnapshot().at(-1)?.parentId).toBe("a");

    stack.closeTop();
    expect(stack.getSnapshot().map((entry) => entry.id)).toEqual(["a"]);

    stack.closeTop();
    expect(stack.getSnapshot()).toEqual([]);
  });

  test("closing a parent removes it and every later descendant", () => {
    const stack = createOverlayStack();
    stack.open(stackEntry("a"));
    stack.open(stackEntry("b", { parentId: "a" }));
    stack.open(stackEntry("c", { parentId: "b" }));
    stack.open(stackEntry("d"));

    stack.close("a");

    expect(stack.getSnapshot().map((entry) => entry.id)).toEqual(["d"]);
  });

  test("getSnapshot keeps its reference while unchanged and refreshes on change", () => {
    const stack = createOverlayStack();

    const empty = stack.getSnapshot();
    expect(stack.getSnapshot()).toBe(empty);

    stack.open(stackEntry("a"));
    const opened = stack.getSnapshot();
    expect(opened).not.toBe(empty);
    expect(stack.getSnapshot()).toBe(opened);

    stack.close("a");
    expect(stack.getSnapshot()).not.toBe(opened);
  });

  test("subscribe notifies on open and close until unsubscribed", () => {
    const stack = createOverlayStack();
    let calls = 0;
    const unsubscribe = stack.subscribe(() => {
      calls += 1;
    });

    stack.open(stackEntry("a"));
    stack.close("a");
    expect(calls).toBe(2);

    unsubscribe();
    stack.open(stackEntry("b"));
    stack.close("b");
    expect(calls).toBe(2);
  });
});

describe("resolveOverlayPresentation", () => {
  test("covers every contract role exactly once", () => {
    const roles = POLICY_MATRIX.map((row) => row.role);

    expect(new Set(roles).size).toBe(roles.length);
    expect([...roles].sort()).toEqual([...CONTRACT_ROLES].sort());
  });

  test("maps every role at compact, medium and expanded", () => {
    for (const row of POLICY_MATRIX) {
      expect([row.role, resolveOverlayPresentation(row.role, "compact")]).toEqual([
        row.role,
        row.compact,
      ]);
      expect([row.role, resolveOverlayPresentation(row.role, "medium")]).toEqual([
        row.role,
        row.medium,
      ]);
      expect([row.role, resolveOverlayPresentation(row.role, "expanded")]).toEqual([
        row.role,
        row.expanded,
      ]);
    }
  });
});

const ALPHA_CONTENT = <p>alpha</p>;
const BRAVO_CONTENT = <p>bravo</p>;

const OverlayHarness = () => {
  const overlay = useOverlay();

  return (
    <div>
      <button
        type="button"
        onClick={() => overlay.open(stackEntry("a", { content: ALPHA_CONTENT }))}
      >
        open a
      </button>
      <button
        type="button"
        onClick={() =>
          overlay.open(
            stackEntry("b", {
              role: "contextual-detail",
              parentId: "a",
              content: BRAVO_CONTENT,
            }),
          )
        }
      >
        open b
      </button>
      <button type="button" onClick={() => overlay.close("a")}>
        close a
      </button>
      <button type="button" onClick={() => overlay.closeTop()}>
        close top
      </button>
      <output data-testid="entry-ids">{overlay.entries.map((entry) => entry.id).join(",")}</output>
    </div>
  );
};

function renderOverlay(): RenderResult {
  return renderDom(
    <OverlayProvider>
      <OverlayHost />
      <OverlayHarness />
    </OverlayProvider>,
  );
}

const escapeOnTop = (): void => {
  const overlays = document.querySelectorAll("[data-overlay-id]");
  fireEvent.keyDown(overlays.item(overlays.length - 1) ?? document.body, { key: "Escape" });
};

describe("OverlayProvider and OverlayHost", () => {
  test("renders the top entry as a native dialog with data-overlay-id and dialog semantics", () => {
    const view = renderOverlay();

    fireEvent.click(view.getByRole("button", { name: "open a" }));
    fireEvent.click(view.getByRole("button", { name: "open b" }));

    expect(view.getByTestId("entry-ids").textContent).toBe("a,b");

    const top = document.querySelector<HTMLElement>('[data-overlay-id="b"]');
    expect(top).not.toBeNull();
    // Native <dialog open> carries the dialog role implicitly; the tag itself is the contract.
    expect(top?.tagName).toBe("DIALOG");
    expect(top?.getAttribute("aria-modal")).toBe("true");
    expect(view.getByRole("dialog")).toBe(top!);
    expect(top?.contains(view.getByText("bravo"))).toBe(true);
  });

  test("Escape closes the top overlay first, then the parent, restoring the opener", () => {
    const view = renderOverlay();
    const opener = view.getByRole("button", { name: "open a" });
    opener.focus();

    fireEvent.click(opener);
    fireEvent.click(view.getByRole("button", { name: "open b" }));

    escapeOnTop();
    expect(document.querySelector('[data-overlay-id="b"]')).toBeNull();
    expect(document.querySelector('[data-overlay-id="a"]')).not.toBeNull();

    escapeOnTop();
    expect(document.querySelector("[data-overlay-id]")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  test("locks body scroll once for any depth and restores the prior value", () => {
    document.body.style.overflow = "scroll";
    const view = renderOverlay();

    fireEvent.click(view.getByRole("button", { name: "open a" }));
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.click(view.getByRole("button", { name: "open b" }));
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.click(view.getByRole("button", { name: "close top" }));
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.click(view.getByRole("button", { name: "close a" }));
    expect(document.body.style.overflow).toBe("scroll");
  });

  test("unmount restores scroll and removes its keydown listener", () => {
    document.body.style.overflow = "auto";
    const tracker = trackDocumentKeydown();

    try {
      const view = renderOverlay();
      fireEvent.click(view.getByRole("button", { name: "open a" }));
      expect(document.body.style.overflow).toBe("hidden");

      view.unmount();

      expect(document.body.style.overflow).toBe("auto");
      expect(tracker.count()).toBe(0);
    } finally {
      tracker.restore();
    }
  });

  test("useOverlay outside the provider throws", () => {
    const Orphan = () => {
      useOverlay();
      return null;
    };

    expect(() => renderDom(<Orphan />)).toThrow();
  });
});

interface KeydownTracker {
  count(): number;
  restore(): void;
}

function trackDocumentKeydown(): KeydownTracker {
  const live = new Set<EventListenerOrEventListenerObject>();
  const addDescriptor = Object.getOwnPropertyDescriptor(document, "addEventListener");
  const removeDescriptor = Object.getOwnPropertyDescriptor(document, "removeEventListener");
  const add = document.addEventListener.bind(document);
  const remove = document.removeEventListener.bind(document);

  Object.defineProperty(document, "addEventListener", {
    configurable: true,
    writable: true,
    value: (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ): void => {
      if (type === "keydown") live.add(listener);
      add(type, listener, options);
    },
  });

  Object.defineProperty(document, "removeEventListener", {
    configurable: true,
    writable: true,
    value: (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | EventListenerOptions,
    ): void => {
      if (type === "keydown") live.delete(listener);
      remove(type, listener, options);
    },
  });

  return {
    count: () => live.size,
    restore: () => {
      if (addDescriptor === undefined) Reflect.deleteProperty(document, "addEventListener");
      else Object.defineProperty(document, "addEventListener", addDescriptor);
      if (removeDescriptor === undefined) Reflect.deleteProperty(document, "removeEventListener");
      else Object.defineProperty(document, "removeEventListener", removeDescriptor);
    },
  };
}

beforeEach(() => {
  document.body.style.overflow = "";
});

afterEach(() => {
  cleanup();
  document.body.style.overflow = "";
});
