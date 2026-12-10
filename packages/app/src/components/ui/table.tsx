"use client";

import * as React from "react";
import { cn } from "cn";

interface TableProps extends React.ComponentProps<"table"> {
  /** `fill` stretches the table across its container; `fit` sizes it to its content. */
  layout?: "fill" | "fit";
  /** Rendered after the table, still inside the scrolling container. */
  footer?: React.ReactNode;
}

function Table({ className, layout = "fill", footer, ...props }: TableProps) {
  return (
    <div
      data-slot="table-container"
      className="container-query w-full flex-1 min-h-0 overflow-auto rounded-(--r-inner) [--r-inner:max(calc(var(--r-outer)_-_var(--inset)),0px)]"
    >
      <table
        data-slot="table"
        className={cn(
          layout === "fill" ? "w-full" : "w-auto",
          "caption-bottom type-control",
          className,
        )}
        {...props}
      />
      {footer}
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return <thead data-slot="table-header" className={cn("table-head", className)} {...props} />;
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn(
        "[&_tr:last-child>*:first-child]:rounded-bl-(--r-inner) [&_tr:last-child>*:last-child]:rounded-br-(--r-inner)",
        className,
      )}
      {...props}
    />
  );
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "relative z-(--z-table-row) min-h-(--row-table) transition-colors hover:bg-(--state-hover-fill) has-aria-expanded:bg-(--state-selected-fill) has-aria-expanded:text-(--state-selected-ink)",
        className,
      )}
      {...props}
    />
  );
}

function TableHead({ className, scope = "col", ...props }: React.ComponentProps<"th">) {
  return (
    <th
      scope={scope}
      data-slot="table-head"
      className={cn(
        "h-(--table-head-h) px-2 text-left align-middle font-medium whitespace-normal",
        className,
      )}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "px-2 py-1 align-middle type-data whitespace-nowrap [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
        className,
      )}
      {...props}
    />
  );
}

export { Table, TableHeader, TableBody, TableHead, TableRow, TableCell };
