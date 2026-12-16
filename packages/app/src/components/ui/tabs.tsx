"use client";

import { createContext, memo, useContext } from "react";
import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { useLightRef } from "@/lib/light/use-light-ref";

import { surfaceAttrs } from "@/components/surface/surface-attrs";

const CONTROL_SURFACE = surfaceAttrs({ role: "control" });
const WELL_SURFACE = surfaceAttrs({ role: "well" });

const InWell = createContext(false);

const Tabs = memo(function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: TabsPrimitive.Root.Props) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      orientation={orientation}
      data-orientation={orientation}
      className={cn("group/tabs flex gap-inline data-horizontal:flex-col", className)}
      {...props}
    />
  );
});

const tabsListVariants = cva(
  "group/tabs-list inline-flex w-fit items-center justify-center p-(--seg-inset) type-control text-muted-foreground group-data-horizontal/tabs:h-control group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col group-data-vertical/tabs:items-stretch",
  {
    variants: {
      variant: {
        default: "",
        line: "gap-1",
        rail: "gap-1 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

const TabsList = memo(function TabsList({
  className,
  variant = "default",
  children,
  ...props
}: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants>) {
  const isWell = variant === "default";
  const lightRef = useLightRef();
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      data-shape={isWell ? "capsule" : undefined}
      ref={lightRef}
      {...(isWell ? WELL_SURFACE : undefined)}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    >
      <InWell.Provider value={isWell}>{children}</InWell.Provider>
    </TabsPrimitive.List>
  );
});

const tabsTriggerVariants = cva(
  "cursor-pointer motion-control hit-area data-active:duration-(--dur-base) inline-flex min-w-0 flex-1 items-center justify-center gap-(--control-gap) px-(--control-px) font-medium whitespace-nowrap focus-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-(--state-disabled-opacity) aria-disabled:pointer-events-none aria-disabled:cursor-not-allowed aria-disabled:opacity-(--state-disabled-opacity) group-data-[variant=line]/tabs-list:bg-none group-data-[variant=line]/tabs-list:bg-transparent group-data-[variant=line]/tabs-list:shadow-none group-data-[variant=line]/tabs-list:hover:bg-transparent group-data-[variant=line]/tabs-list:data-active:bg-transparent [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-(--icon)",
  {
    variants: {
      variant: {
        default:
          "group-data-[variant=default]/tabs-list:h-[calc(100%-2*var(--seg-inset))] border-b-2 border-b-transparent hover:bg-(--state-hover-fill) data-active:border-b-(--selected-ink) data-active:bg-(--selected-fill) data-active:text-(--state-selected-ink) data-active:hover:bg-(--selected-fill)",
        line: "h-control flex-none rounded-none border-b-2 py-0 shadow-none data-active:border-b-brand data-active:bg-transparent data-active:shadow-none data-active:text-(--selected-ink)",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

type TabsTriggerVariant = NonNullable<VariantProps<typeof tabsTriggerVariants>["variant"]>;

function resolveTriggerVariant(
  variant: TabsTriggerVariant | "text" | null | undefined,
): TabsTriggerVariant {
  if (variant === "text") return "line";
  return variant ?? "default";
}

const TabsTrigger = memo(function TabsTrigger({
  className,
  variant = "default",
  ...props
}: TabsPrimitive.Tab.Props & { variant?: TabsTriggerVariant | "text" }) {
  const inWell = useContext(InWell);
  const resolvedVariant = resolveTriggerVariant(variant);
  const lightRef = useLightRef();
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      data-variant={resolvedVariant}
      ref={lightRef}
      {...(inWell && resolvedVariant === "default" ? CONTROL_SURFACE : undefined)}
      className={cn(
        "relative group-data-vertical/tabs:h-auto group-data-vertical/tabs:flex-none group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start",
        tabsTriggerVariants({ variant: resolvedVariant }),
        className,
      )}
      {...props}
    />
  );
});

const TabsContent = memo(function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn("flex-1 type-body", className)}
      {...props}
    />
  );
});

export { Tabs, TabsList, TabsTrigger, TabsContent };
