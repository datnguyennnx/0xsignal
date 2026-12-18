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
