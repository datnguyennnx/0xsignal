import type { ReactNode } from "react";

interface StatusRowProps {
  readonly label: string;
  readonly children: ReactNode;
}

export function StatusRow({ label, children }: StatusRowProps) {
  return (
    <div className="flex min-h-(--control-h) items-center justify-between gap-inline border-b border-border/40 py-1 last:border-b-0">
      <span className="type-label text-muted-foreground">{label}</span>
      <div className="flex min-w-0 items-center justify-end type-data tabular-nums text-foreground">
        {children}
      </div>
    </div>
  );
}
