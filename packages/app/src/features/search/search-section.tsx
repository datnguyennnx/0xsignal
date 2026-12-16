import { memo, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";

import type { MobilePage } from "@/lib/mobile-page-index";

const SECTION_CLASS = "flex min-w-0 flex-col gap-(--space-2)";
const HEADING_CLASS =
  "px-(--space-3) type-label font-medium uppercase tracking-(--tracking-label) text-muted-foreground";
const CARD_CLASS =
  "flex min-w-0 flex-col overflow-hidden rounded-(--radius-panel) bg-(--surface-elevated)";
const ROW_CLASS =
  "relative min-w-0 after:pointer-events-none after:absolute after:inset-x-(--space-3) after:bottom-0 after:h-px after:bg-(--border-subtle) last:after:hidden";
const PAGE_ROW_CLASS =
  "focus-ring press select-none flex min-h-[4rem] w-full min-w-0 items-center gap-3 px-(--space-3) py-(--space-2) text-left transition-colors duration-(--dur-fast) hover:bg-(--control-hover-bg) active:bg-(--control-hover-bg)";

interface SearchSectionProps {
  readonly sectionId: string;
  readonly label: string;
  readonly children: ReactNode;
}

export function SearchSection({ sectionId, label, children }: SearchSectionProps) {
  return (
    <section data-search-section={sectionId} aria-label={label} className={SECTION_CLASS}>
      <h2 className={HEADING_CLASS}>{label}</h2>
      <div data-search-card="" className={CARD_CLASS}>
        {children}
      </div>
    </section>
  );
}

export function SearchRow({ children }: { readonly children: ReactNode }) {
  return (
    <div data-search-row="" className={ROW_CLASS}>
      {children}
    </div>
  );
}

export interface SearchPageRowProps {
  readonly page: MobilePage;
  readonly onSelect: (page: MobilePage) => void;
  readonly onWarm: (page: MobilePage) => void;
}

export const SearchPageRow = memo(function SearchPageRow({
  page,
  onSelect,
  onWarm,
}: SearchPageRowProps) {
  const Icon = page.icon;

  return (
    <button
      type="button"
      data-page={page.id}
      onPointerDown={
        page.action === "connect-wallet"
          ? () => {
              onWarm(page);
            }
          : undefined
      }
      onClick={() => {
        onSelect(page);
      }}
      className={PAGE_ROW_CLASS}
    >
      <span className="flex size-(--icon-btn) shrink-0 items-center justify-center rounded-full bg-(--well-fill) text-foreground">
        <Icon aria-hidden="true" className="size-icon" strokeWidth={1.75} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate type-control font-medium text-foreground">{page.label}</span>
        <span className="truncate type-label text-secondary-foreground">{page.description}</span>
      </span>
      <ChevronRight
        aria-hidden="true"
        className="size-icon-sm shrink-0 text-muted-foreground"
        strokeWidth={1.75}
      />
    </button>
  );
});
