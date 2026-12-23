/// <reference types="bun-types" />
import "../../../test/setup";
import { afterEach, describe, expect, test } from "bun:test";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { fireEvent, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { cleanup, renderDom } from "../../../test/render";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTitleRow,
} from "./dialog";
import { Input } from "./input";

afterEach(cleanup);

function TransitionProbe() {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger>Open dialog</DialogPrimitive.Trigger>
      <DialogContent layout="dialog">
        <DialogHeader>
          <DialogTitle>Probe dialog</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogClose>Close dialog</DialogClose>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

describe("dialog motion", () => {
  test("opens and closes with live CSS motion and no view transition snapshot", async () => {
    const descriptor = Object.getOwnPropertyDescriptor(document, "startViewTransition");
    let snapshots = 0;
    Object.defineProperty(document, "startViewTransition", {
      configurable: true,
      writable: true,
      value: () => {
        snapshots += 1;
        return { finished: Promise.resolve() };
      },
    });

    try {
      renderDom(<TransitionProbe />);
      const trigger = document.querySelector<HTMLButtonElement>("button");
      expect(trigger).not.toBeNull();
      trigger?.focus();
      fireEvent.click(trigger!);

      const content = await waitFor(() => {
        const node = document.querySelector<HTMLElement>('[data-slot="dialog-content"]');
        expect(node).not.toBeNull();
        return node!;
      });
      expect(content.className).not.toContain("view-transition-name");
      expect(snapshots).toBe(0);
      expect(document.documentElement.dataset.viewTransition).toBeUndefined();

      fireEvent.click(within(content).getByRole("button", { name: "Close dialog" }));
      await waitFor(() => {
        expect(document.querySelector('[data-slot="dialog-content"]')).toBeNull();
      });
      expect(snapshots).toBe(0);
    } finally {
      if (descriptor === undefined) Reflect.deleteProperty(document, "startViewTransition");
      else Object.defineProperty(document, "startViewTransition", descriptor);
    }
  });
});

function dialogLayer(node: HTMLElement): { token: string; offset: number } {
  const match = /var\((--z-(?:scrim|modal))\) \+ (\d+)/.exec(node.style.zIndex);
  if (match === null) throw new Error(`missing dialog layer: ${node.style.zIndex}`);
  return { token: match[1] ?? "", offset: Number(match[2]) };
}

function NestedDialogProbe({
  onOuterOpenChange,
  onInnerOpenChange,
}: {
  onOuterOpenChange: (open: boolean) => void;
  onInnerOpenChange?: (open: boolean) => void;
}) {
  const [innerOpen, setInnerOpen] = useState(true);

  return (
    <Dialog open onOpenChange={onOuterOpenChange}>
      <DialogContent layout="workspace">
        <DialogTitle>Outer dialog</DialogTitle>
        <Dialog
          open={innerOpen}
          onOpenChange={(next) => {
            setInnerOpen(next);
            onInnerOpenChange?.(next);
          }}
        >
          <DialogContent layout="workspace">
            <DialogTitle>Inner dialog</DialogTitle>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}

describe("dialog layering", () => {
  test("nested dialogs render a scrim above the parent surface and close top-first", () => {
    let outerCloses = 0;
    let innerCloses = 0;
    const view = renderDom(
      <NestedDialogProbe
        onOuterOpenChange={() => {
          outerCloses += 1;
        }}
        onInnerOpenChange={() => {
          innerCloses += 1;
        }}
      />,
    );

    const contents = Array.from(
      document.querySelectorAll<HTMLElement>('[data-slot="dialog-content"]'),
    );
    expect(contents).toHaveLength(2);
    const outer = contents[0]!;
    const inner = contents[1]!;

    const overlays = Array.from(
      document.querySelectorAll<HTMLElement>('[data-slot="dialog-overlay"]'),
    );
    const outerOverlay = overlays.find((node) => dialogLayer(node).offset === 0);
    const innerOverlay = overlays.find((node) => dialogLayer(node).offset === 10);

    expect(outerOverlay?.className).toContain("scrim");
    expect(innerOverlay?.className).toContain("scrim");
    expect(innerOverlay?.hidden).toBe(false);
    expect(dialogLayer(outer)).toEqual({ token: "--z-modal", offset: 0 });
    expect(dialogLayer(inner)).toEqual({ token: "--z-modal", offset: 10 });
    expect(dialogLayer(outerOverlay!)).toEqual({ token: "--z-scrim", offset: 0 });
    expect(dialogLayer(innerOverlay!)).toEqual({ token: "--z-scrim", offset: 10 });

    fireEvent.keyDown(inner, { key: "Escape" });
    expect(innerCloses).toBe(1);
    expect(outerCloses).toBe(0);

    view.unmount();
  });
});

describe("dialog open focus", () => {
  test("the surface takes the open focus and no field is focused", async () => {
    renderDom(
      <Dialog open onOpenChange={() => {}}>
        <DialogContent layout="form">
          <DialogHeader>
            <DialogTitleRow>
              <DialogTitle>Adjust Leverage</DialogTitle>
            </DialogTitleRow>
            <DialogDescription>BTC · Cross · currently 20x</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Input aria-label="Leverage" defaultValue={20} />
            <button type="button">Confirm</button>
          </DialogBody>
        </DialogContent>
      </Dialog>,
    );

    const input = document.querySelector<HTMLInputElement>('input[aria-label="Leverage"]');

    await waitFor(() => {
      expect(document.activeElement?.matches('[data-slot="dialog-content"]')).toBe(true);
    });

    expect(input).not.toBeNull();
    expect(document.activeElement).not.toBe(input);
    expect(document.activeElement?.matches("[tabindex='-1']")).toBe(true);
  });
});
