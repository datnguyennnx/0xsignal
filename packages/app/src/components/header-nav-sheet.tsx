import { useState } from "react";
import { Link, useLocation } from "react-router";
import { Check, Menu } from "lucide-react";
import { MobileSheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { NavIcon } from "@/components/nav-icon";
import { NavConnectWalletAction } from "@/components/user-nav";
import { useWalletAvailable } from "@/components/wallet-provider";
import { isNavActive } from "@/lib/nav-active";
import { NAV_ROUTES } from "@/lib/routes";

const ROW_CLASS =
  "focus-ring motion-control press flex min-h-(--hit-min) items-center gap-inline rounded-(--r-inner) px-(--space-2) type-title font-semibold text-muted-foreground hover:bg-(--control-hover-bg) hover:text-foreground data-active:bg-(--selected-fill) data-active:text-(--selected-ink) data-active:shadow-(--selected-shadow)";

const TRIGGER_CLASS =
  "min-h-(--nav-hit) min-w-(--nav-hit) bg-none text-muted-foreground shadow-none hover:bg-(--control-hover-bg) hover:text-foreground";

const DONE_CLASS = "min-h-(--hit-min) px-(--space-2) text-muted-foreground hover:text-foreground";

export function HeaderNavSheet() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const available = useWalletAvailable();

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Open navigation"
        aria-haspopup="dialog"
        aria-expanded={open}
        className={TRIGGER_CLASS}
        onClick={() => {
          setOpen(true);
        }}
      >
        <Menu className="size-icon" strokeWidth={1.75} />
      </Button>

      <MobileSheet
        open={open}
        onOpenChange={setOpen}
        title="Navigation"
        sheet="nav"
        detent="large"
        className="w-full max-w-none"
        headerAction={
          <Button
            variant="ghost"
            size="auto"
            className={DONE_CLASS}
            onClick={() => {
              setOpen(false);
            }}
          >
            Done
          </Button>
        }
      >
        <nav aria-label="Primary navigation" className="flex flex-col">
          {NAV_ROUTES.map((item) => {
            const active = isNavActive(pathname, item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                data-preload-path={item.path}
                aria-current={active ? "page" : undefined}
                data-active={active || undefined}
                className={ROW_CLASS}
                onClick={() => {
                  setOpen(false);
                }}
              >
                <NavIcon name={item.navIcon} />
                <span className="min-w-0 flex-1">{item.navLabel}</span>
                {active && (
                  <Check aria-hidden="true" className="size-icon shrink-0" strokeWidth={1.75} />
                )}
              </Link>
            );
          })}
        </nav>
        {available && (
          <div className="pt-(--space-2) [&_[data-slot=button]]:w-full">
            <NavConnectWalletAction />
          </div>
        )}
      </MobileSheet>
    </>
  );
}
