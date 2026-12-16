import type { CSSProperties } from "react";

import { Surface } from "@/components/surface/surface";
import { Skeleton, SkeletonText } from "@/components/ui/skeleton";
import { useFormFactor } from "@/lib/form-factor";

const STILL: CSSProperties = { animation: "none" };

const OPTION_ROW_KEYS = ["option-row-1", "option-row-2"] as const;
const BODY_LINE_KEYS = ["line-1", "line-2", "line-3"] as const;

function LoadingBlock({ className }: { readonly className: string }) {
  return <Skeleton aria-hidden="true" style={STILL} className={className} />;
}

function LoadingText({ className }: { readonly className: string }) {
  return <SkeletonText aria-hidden="true" style={STILL} className={className} />;
}

function OptionRowSkeleton() {
  return (
    <div className="flex min-h-(--control-h-cta) items-center gap-(--control-gap) px-(--control-px) py-(--control-gap)">
      <LoadingBlock className="size-(--ctl-sm) shrink-0 rounded-control" />
      <LoadingText className="w-28 type-control" />
    </div>
  );
}

function OptionsSkeleton() {
  return (
    <div className="flex min-w-0 flex-col gap-stack">
      <div className="flex flex-col gap-(--control-gap)">
        <LoadingText className="w-16 type-label" />
        <div className="flex flex-col gap-1">
          {OPTION_ROW_KEYS.map((key) => (
            <OptionRowSkeleton key={key} />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-(--control-gap)">
        <LoadingText className="w-12 type-label" />
        <div className="flex flex-col gap-1">
          {OPTION_ROW_KEYS.map((key) => (
            <OptionRowSkeleton key={`social-${key}`} />
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-(--control-gap)">
        <LoadingText className="w-16 type-label" />
        <div className="flex flex-col gap-(--control-gap)">
          <LoadingText className="w-24 type-label" />
          <LoadingBlock className="h-(--control-h-cta) w-full rounded-control" />
          <LoadingBlock className="h-(--control-h-cta) w-full rounded-control" />
        </div>
      </div>
    </div>
  );
}

function ExplainerSkeleton() {
  return (
    <div className="flex max-w-(--measure-form) flex-col gap-(--space-3)">
      <div className="flex flex-col gap-(--control-gap)">
        <LoadingText className="w-48 type-title" />
        <div className="flex flex-col gap-1">
          {BODY_LINE_KEYS.map((key, index) => (
            <LoadingText
              key={key}
              className={
                index === BODY_LINE_KEYS.length - 1 ? "w-4/5 type-body" : "w-full type-body"
              }
            />
          ))}
        </div>
        <LoadingText className="w-24 type-control" />
      </div>
      <div
        aria-hidden="true"
        className="h-px w-full shrink-0 bg-linear-to-r from-transparent via-foreground/10 to-transparent"
      />
      <div className="flex flex-col gap-(--control-gap)">
        <LoadingText className="w-40 type-title" />
        <div className="flex flex-col gap-1">
          <LoadingText className="w-full type-body" />
          <LoadingText className="w-3/4 type-body" />
        </div>
      </div>
    </div>
  );
}

export function ConnectWalletPanelsSkeleton({ layout }: { readonly layout: "split" | "stacked" }) {
  return (
    <output
      aria-busy="true"
      aria-live="polite"
      data-wallet-panels-loading=""
      className="@container block"
    >
      <span className="sr-only">Loading wallet options</span>
      {layout === "split" ? (
        <div className="grid grid-cols-1 gap-stack @min-[36rem]:grid-cols-[minmax(0,4fr)_1px_minmax(0,6fr)]">
          <OptionsSkeleton />
          <div
            aria-hidden="true"
            className="h-px w-full shrink-0 bg-linear-to-r from-transparent via-foreground/10 to-transparent @min-[36rem]:h-auto @min-[36rem]:w-px @min-[36rem]:bg-linear-to-b"
          />
          <div className="flex min-w-0 flex-col">
            <ExplainerSkeleton />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-stack">
          <OptionsSkeleton />
          <ExplainerSkeleton />
        </div>
      )}
    </output>
  );
}

export function ConnectWalletLoadingShell() {
  const formFactor = useFormFactor();
  const stacked = formFactor !== "expanded";

  return (
    <output aria-busy="true" aria-live="polite" data-wallet-loading="" className="contents">
      <span className="sr-only">Loading wallet connect</span>
      <div aria-hidden="true" className="scrim fixed inset-0 z-(--z-scrim)" />
      <Surface
        surfaceRole="overlay"
        solid
        radius="overlay"
        aria-hidden="true"
        className={
          stacked
            ? "fixed inset-x-0 bottom-0 z-(--z-modal) flex max-h-[80dvh] flex-col overflow-hidden px-(--panel-pad) pt-(--space-2) pb-(--space-3)"
            : "fixed inset-0 z-(--z-modal) m-auto flex max-h-[85vh] w-(--dialog-split-w) flex-col overflow-hidden p-(--panel-pad)"
        }
      >
        {stacked && (
          <div
            aria-hidden="true"
            className="mx-auto mb-(--space-2) h-1 w-10 shrink-0 rounded-full bg-foreground/20"
          />
        )}
        <div className="flex shrink-0 flex-col gap-(--space-1)">
          <LoadingText className="w-36 type-title" />
          <LoadingText className="w-64 max-w-full type-body" />
        </div>
        <div className="mt-(--gap-stack) flex min-h-0 flex-col gap-stack">
          <ConnectWalletPanelsSkeleton layout={stacked ? "stacked" : "split"} />
        </div>
      </Surface>
    </output>
  );
}
