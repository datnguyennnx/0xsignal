/// <reference types="bun-types" />
import "../../test/setup";
import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, type ComponentType, type ReactNode } from "react";
import { MemoryRouter } from "react-router";
import * as whaleTableModule from "@/features/whales/components/whale-positions-table";
import { stubModule } from "../../test/isolate";
import { cleanup, renderDom } from "../../test/render";
import { position } from "@/test/fixtures";
import { queryKeys } from "@/lib/query-keys";
import { defaultInstrumentPath } from "@/lib/route-registry";
import { PageShell } from "@/components/page-shell";

interface PageHeaderProps {
  readonly title?: string;
  readonly subtitle?: ReactNode;
  readonly metric?: ReactNode;
  readonly className?: string;
}

interface ShellProps {
  readonly title: string;
  readonly variant: "flow" | "fill";
  readonly subtitle?: ReactNode;
  readonly metric?: ReactNode;
  readonly children?: ReactNode;
}

const PAGE_HEADER_MODULE = "./page-header";

const loadPageHeader = async (): Promise<ComponentType<PageHeaderProps>> => {
  const module = (await import(PAGE_HEADER_MODULE)) as {
    PageHeader: ComponentType<PageHeaderProps>;
  };
  return module.PageHeader;
};

const whaleTable = stubModule(whaleTableModule, () => ({
  WhalePositionsTable: () => null,
}));

const { WhalesPage } = await import("@/pages/whales");

afterAll(() => {
  whaleTable.restore();
});

afterEach(() => {
  cleanup();
});

const classTokens = (element: Element | null): string[] =>
  (element?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

const hasClass = (element: Element | null, token: string): boolean =>
  classTokens(element).includes(token);

const createClient = (): QueryClient =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, refetchOnMount: false },
    },
  });

const mountWith = (pathname: string, element: ReactNode, client: QueryClient) =>
  renderDom(
    createElement(
      QueryClientProvider,
      { client },
      createElement(MemoryRouter, { initialEntries: [pathname] }, element),
    ),
  );

const mount = (pathname: string, element: ReactNode) =>
  mountWith(pathname, element, createClient());

const Shell = PageShell as unknown as ComponentType<ShellProps>;

describe("page header", () => {
  test("renders one visible h1 with the subtitle and metric slots", async () => {
    const PageHeader = await loadPageHeader();
    const view = mount(
      defaultInstrumentPath(),
      createElement(PageHeader, {
        title: "Trade",
        subtitle: "BTC/USD",
        metric: "$67,432.10",
      }),
    );
    const headings = view.container.querySelectorAll("h1");

    expect(headings).toHaveLength(1);
    expect(headings[0]!.textContent).toBe("Trade");
    expect(hasClass(headings[0]!, "sr-only")).toBe(false);
    expect(view.container.textContent).toContain("BTC/USD");
    expect(view.container.textContent).toContain("$67,432.10");
    expect(view.container.querySelector("h1.sr-only")).toBeNull();
  });

  test("falls back to the route title and keeps the calendar month", async () => {
    const PageHeader = await loadPageHeader();
    const view = mount("/calendar", createElement(PageHeader, { subtitle: "December 2026" }));
    const heading = view.container.querySelector("h1");

    expect(heading).not.toBeNull();
    expect(heading!.textContent).toBe("Calendar");
    expect(hasClass(heading!, "sr-only")).toBe(false);
    expect(view.container.textContent).toContain("December 2026");
  });

  test("wires the portfolio value through PageShell without a duplicate sr-only heading", () => {
    const view = mount(
      "/portfolio",
      createElement(Shell, {
        title: "Portfolio",
        variant: "flow",
        metric: "$12,345.67",
      }),
    );
    const headings = view.container.querySelectorAll("h1");

    expect(headings).toHaveLength(1);
    expect(headings[0]!.textContent).toBe("Portfolio");
    expect(hasClass(headings[0]!, "sr-only")).toBe(false);
    expect(view.container.textContent).toContain("$12,345.67");
    expect(view.container.querySelector("h1.sr-only")).toBeNull();
  });

  test("counts unique whale wallets from the loaded rows", () => {
    const client = createClient();
    client.setQueryData(queryKeys.whales.positions({}), {
      pages: [
        {
          positions: [
            position({
              userAddress: "0xA",
              coin: "ETH",
              entryTime: "2026-01-01T00:00:00.000Z",
            }),
            position({
              userAddress: "0xA",
              coin: "BTC",
              entryTime: "2026-01-02T00:00:00.000Z",
            }),
            position({
              userAddress: "0xB",
              coin: "ETH",
              entryTime: "2026-01-03T00:00:00.000Z",
            }),
          ],
        },
        {
          positions: [
            position({
              userAddress: "0xC",
              coin: "SOL",
              entryTime: "2026-01-04T00:00:00.000Z",
            }),
            position({
              userAddress: "0xC",
              coin: "ETH",
              entryTime: "2026-01-05T00:00:00.000Z",
            }),
          ],
        },
      ],
      pageParams: [null, "cursor-2"],
    });

    const view = mountWith("/whales", createElement(WhalesPage), client);
    const text = view.container.textContent ?? "";
    const headings = view.container.querySelectorAll("h1");

    expect(headings).toHaveLength(1);
    expect(headings[0]!.textContent).toBe("Whales");
    expect(hasClass(headings[0]!, "sr-only")).toBe(false);
    expect(text).toMatch(/\b3\b/);
    expect(text).toMatch(/unique wallets?/i);
  });
});
