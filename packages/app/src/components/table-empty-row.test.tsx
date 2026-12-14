/// <reference types="bun-types" />
import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, renderDom, renderMarkup } from "../../test/render";

import { TableEmptyRow } from "./table-empty-row";

type TableEmptyRowMountProps = {
  colSpan: number;
  status: "loading" | "ready" | "empty" | "error";
  onRetry?: (() => void) | undefined;
  emptyTitle: string;
  rows?: number;
};

function mountEmptyRow(props: TableEmptyRowMountProps) {
  return renderDom(
    <table>
      <tbody>
        <TableEmptyRow {...props} />
      </tbody>
    </table>,
  );
}

describe("TableEmptyRow states", () => {
  afterEach(() => {
    cleanup();
  });

  test("the error state forwards its retry callback to the shared ErrorState", () => {
    let calls = 0;
    const view = mountEmptyRow({
      colSpan: 3,
      status: "error",
      emptyTitle: "Orders",
      onRetry: () => {
        calls += 1;
      },
    });

    fireEvent.click(view.getByRole("button", { name: "Retry" }));

    expect(calls).toBe(1);
  });

  test("loading renders skeleton rows with a polite live region", () => {
    const html = renderMarkup(
      <TableEmptyRow colSpan={3} status="loading" rows={2} emptyTitle="Orders" />,
    );

    expect(html).toContain("<output");
    expect(html).not.toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('aria-hidden="true"');
  });

  test("error renders the shared alert and retry affordance", () => {
    const html = renderMarkup(
      <TableEmptyRow colSpan={3} status="error" emptyTitle="Orders" onRetry={() => {}} />,
    );

    expect(html).toContain('role="alert"');
    expect(html).toContain("Unable to load data");
    expect(html).toContain("Retry");
  });

  test("the empty state names the object instead of falling back to a generic label", () => {
    const html = renderMarkup(
      <TableEmptyRow colSpan={3} status="empty" emptyTitle="No open orders" />,
    );

    expect(html).toContain("No open orders");
    expect(html).not.toContain('role="alert"');
  });
});
