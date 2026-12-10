/// <reference types="bun-types" />
import "../../../test/setup";
import { afterEach, describe, expect, test } from "bun:test";
import { waitFor } from "@testing-library/react";
import { cleanup, renderDom } from "../../../test/render";
import {
  Dialog,
  DialogBody,
  DialogCloseButton,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTitleRow,
} from "./dialog";
import { Input } from "./input";

afterEach(cleanup);

describe("dialog open focus", () => {
  test("the surface takes the open focus and no field is focused", async () => {
    renderDom(
      <Dialog open onOpenChange={() => {}}>
        <DialogContent layout="form" showCloseButton={false}>
          <DialogHeader>
            <DialogTitleRow>
              <DialogTitle>Adjust Leverage</DialogTitle>
              <DialogCloseButton />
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
    expect(input?.className).not.toContain("focus-visible");
    expect(document.activeElement?.matches("[tabindex='-1']")).toBe(true);
  });
});
