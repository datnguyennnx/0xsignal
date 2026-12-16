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
  loadingColumns?: readonly {
    key: string;
    className?: string;
    width?: string;
    lines?: 1 | 2;
  }[];
  loadingRowClassName?: string;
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

  test("loading uses the table row height without the empty-state floor", () => {
    const html = renderMarkup(
      <TableEmptyRow colSpan={3} status="loading" rows={2} emptyTitle="Orders" />,
    );

    expect(html.match(/\sh-\(--row-table\)/g)).toHaveLength(2);
    expect(html).not.toContain("min-h-(--empty-min-h)");
    expect(html).not.toContain("py-6");
  });

  test("loading aligns rows to column descriptors and a custom row height", () => {
    const html = renderMarkup(
      <table>
        <tbody>
          <TableEmptyRow
            colSpan={3}
            status="loading"
            rows={2}
            loadingColumns={[
              { key: "rank", className: "col-num px-3", width: "w-4" },
              { key: "user", className: "col-addr px-3", width: "w-3/4" },
              { key: "pnl", className: "col-num px-3", width: "w-1/2", lines: 2 },
            ]}
            loadingRowClassName="h-12"
            emptyTitle="Positions"
          />
        </tbody>
      </table>,
    );

    expect(html.match(/<tr[^>]*class="[^"]*\bh-12\b/g)).toHaveLength(2);
    expect(html).toContain("col-num px-3");
    expect(html).toContain("col-addr px-3");
    expect(html).toContain("w-4");
    expect(html).toContain("w-3/4");
    expect(html).toContain("w-1/2");
    expect(html).toContain("mt-1 h-[1.2em] w-1/2 type-label");
    expect(html).not.toContain("min-h-(--empty-min-h)");
    expect(html).not.toContain("py-6");
    expect(html).toContain('aria-live="polite"');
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
