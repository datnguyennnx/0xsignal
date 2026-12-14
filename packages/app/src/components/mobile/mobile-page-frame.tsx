import type { ReactNode } from "react";
import { cn } from "cn";

import { MobileBackHeader } from "./mobile-back-header";

type DataAttributes = { readonly [key: `data-${string}`]: string | undefined };

interface MobilePageFrameProps {
  readonly title: ReactNode;
  readonly onBack: () => void;
  readonly children: ReactNode;
  readonly actions?: ReactNode | undefined;
  readonly back?: "plain" | "glass" | undefined;
  readonly backLabel?: string | undefined;
  readonly className?: string | undefined;
  readonly bodyClassName?: string | undefined;
  readonly titleClassName?: string | undefined;
  readonly scroll?: boolean | undefined;
  readonly embedded?: boolean | undefined;
  readonly rootData?: DataAttributes | undefined;
  readonly bodyData?: DataAttributes | undefined;
}

const FRAME_CLASS = "flex h-full min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden";
const EMBEDDED_FRAME_CLASS = "flex w-full min-w-0 flex-col";
const SCROLL_BODY_CLASS = "min-h-0 w-full flex-1 overflow-y-auto overscroll-contain";
const PANEL_BODY_CLASS = "flex min-h-0 w-full flex-1 flex-col";
const EMBEDDED_BODY_CLASS = "flex w-full flex-col";
/* An embedded page scrolls with its parent, so its title belongs to the page instead of a
   pinned band: same canvas, no divider, nothing that reads as a second surface. */
const EMBEDDED_HEADER_CLASS = "static border-b-0 bg-transparent";

export const MOBILE_SCROLL_PAD_CLASS = "pb-(--mobile-scroll-pad)";
export const MOBILE_SCROLL_PAD_LEGACY_CLASS =
  "pb-[calc(var(--nav-h)+var(--float-inset)+env(safe-area-inset-bottom)+1rem)]";

export function MobilePageFrame({
  title,
  onBack,
  children,
  actions,
  back = "plain",
  backLabel = "Back",
  className,
  bodyClassName,
  titleClassName,
  scroll = true,
  embedded = false,
  rootData,
  bodyData,
}: MobilePageFrameProps) {
  const scrolling = embedded ? false : scroll;
  const bodyClass = scrolling
    ? SCROLL_BODY_CLASS
    : embedded
      ? EMBEDDED_BODY_CLASS
      : PANEL_BODY_CLASS;

  return (
    <div
      {...rootData}
      data-mobile-page-frame=""
      className={cn(embedded ? EMBEDDED_FRAME_CLASS : FRAME_CLASS, className)}
    >
      <MobileBackHeader
        title={title}
        onBack={onBack}
        back={back}
        backLabel={backLabel}
        actions={actions}
        titleClassName={titleClassName}
        className={embedded ? EMBEDDED_HEADER_CLASS : undefined}
      />

      <div
        {...bodyData}
        data-mobile-page-scroll={scrolling ? "" : undefined}
        className={cn(bodyClass, scrolling ? MOBILE_SCROLL_PAD_CLASS : undefined, bodyClassName)}
      >
        {children}
      </div>
    </div>
  );
}
