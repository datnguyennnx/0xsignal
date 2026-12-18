/// <reference types="bun-types" />
import { afterEach, describe, expect, test } from "bun:test";

import { cleanup, fireEvent, renderDom, renderMarkup } from "../../../test/render";
import { Segmented, type SegmentedOption } from "./segmented";

const OPTIONS: readonly SegmentedOption<"one" | "two">[] = [
  { value: "one", label: "One" },
  { value: "two", label: "Two" },
];

afterEach(() => {
  cleanup();
});

describe("segmented indicator", () => {
  test("mounts the indicator only after the group can be measured", () => {
    const markup = renderMarkup(
      <Segmented options={OPTIONS} value="one" onValueChange={() => {}} aria-label="View" />,
    );

    expect(markup).not.toContain("segmented-indicator");

    const view = renderDom(
      <Segmented options={OPTIONS} value="one" onValueChange={() => {}} aria-label="View" />,
    );

    const indicator = view.container.querySelector('[data-slot="segmented-indicator"]');
    expect(indicator).not.toBeNull();
    expect(indicator?.parentElement?.dataset.slot).toBe("segmented");
  });

  test("keeps radio semantics and reports a changed option", () => {
    const changes: string[] = [];
    const view = renderDom(
      <Segmented
        options={OPTIONS}
        value="one"
        onValueChange={(next) => changes.push(next)}
        aria-label="View"
      />,
    );

    expect(view.getByRole("radiogroup", { name: "View" })).toBeDefined();
    expect((view.getByRole("radio", { name: "One" }) as HTMLInputElement).checked).toBe(true);
    expect((view.getByRole("radio", { name: "Two" }) as HTMLInputElement).checked).toBe(false);

    fireEvent.click(view.getByRole("radio", { name: "Two" }));
    expect(changes).toEqual(["two"]);
  });

  test("leaves sr-only radio attributes untouched when the parent rerenders", async () => {
    const changes: string[] = [];
    const view = renderDom(
      <Segmented options={OPTIONS} value="one" onValueChange={() => {}} aria-label="View" />,
    );
    const input = view.getByRole("radio", { name: "One" }) as HTMLInputElement;
    const records: MutationRecord[] = [];
    const observer = new MutationObserver((list) => {
      records.push(...list);
    });
    observer.observe(input, { attributes: true });

    view.rerender(
      <Segmented options={OPTIONS} value="one" onValueChange={() => {}} aria-label="View" />,
    );
    view.rerender(
      <Segmented
        options={[...OPTIONS]}
        value="one"
        onValueChange={(next) => changes.push(next)}
        aria-label="View"
      />,
    );
    await Promise.resolve();
    observer.disconnect();

    expect(view.getByRole("radio", { name: "One" })).toBe(input);
    expect(records).toHaveLength(0);
    fireEvent.click(view.getByRole("radio", { name: "Two" }));
    expect(changes).toEqual(["two"]);
  });
});
