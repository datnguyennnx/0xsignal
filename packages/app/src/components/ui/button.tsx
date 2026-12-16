import { memo } from "react";
import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { useLightRef } from "@/lib/light/use-light-ref";

import { surfaceAttrs } from "@/components/surface/surface-attrs";

// Ordinary buttons are content: the control role paints a solid fill and owns the light,
// so no button variant carries a material or a backdrop of its own.
const CONTROL_SURFACE = surfaceAttrs({ role: "control" });

const buttonVariants = cva(
  "group/button cursor-pointer motion-control hit-area inline-flex shrink-0 items-center justify-center type-control font-medium whitespace-nowrap select-none disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-(--state-disabled-opacity) aria-disabled:pointer-events-none aria-disabled:cursor-not-allowed aria-disabled:opacity-(--state-disabled-opacity) invalid-ring [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-icon",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/80",
        cta: "bg-primary text-primary-foreground hover:bg-primary/80",
        accent: "bg-brand-fill text-brand-foreground hover:bg-brand-fill/90",
        outline: "text-foreground",
        secondary: "bg-secondary text-secondary-foreground",
        ghost:
          "bg-(--state-rest-tint) text-foreground hover:bg-(--state-hover-fill) active:bg-(--state-pressed-tint)",
        dismiss:
          "bg-(--state-rest-tint) text-muted-foreground hover:bg-(--state-hover-fill) hover:text-foreground active:bg-(--state-pressed-tint)",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/80",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        md: "h-(--action-h) [--ctl-h:var(--action-h)] gap-(--control-gap) px-(--control-px)",
        cta: "h-(--control-h-cta) [--ctl-h:var(--control-h-cta)] gap-(--control-gap) px-(--control-px)",
        icon: "size-(--icon-btn) [--ctl-h:var(--icon-btn)] p-0 shrink-0 justify-center",
        auto: "h-auto rounded-none px-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "md",
    },
  },
);

const FLAT_VARIANTS: ReadonlySet<string> = new Set(["destructive", "link"]);

// The neutral solid button takes its fill from T3 content; every other solid variant keeps its tint.
const OUTLINE_FILL = "bg-(--button-fill)";

type ControlShape = "capsule" | "rect" | "circle";

type ControlSize = "md" | "cta" | "icon" | "auto";

function fallbackShape(
  size: ControlSize | null | undefined,
  variant: string,
): ControlShape | undefined {
  if (size === "icon") return "circle";
  if (size === "auto") return undefined;
  return variant === "cta" ? "capsule" : "rect";
}

function resolveShape(
  shape: ControlShape | undefined,
  size: ControlSize | null | undefined,
  variant: string,
): ControlShape | undefined {
  if (shape !== undefined) return shape;
  return fallbackShape(size, variant);
}

type ButtonProps = ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants> & {
    shape?: ControlShape;
  };

const Button = memo(function Button({
  className,
  variant = "default",
  size,
  shape,
  ...props
}: ButtonProps) {
  const lightRef = useLightRef();
  const resolvedVariant = variant ?? "default";
  const resolvedSize =
    size ?? (resolvedVariant === "cta" ? "cta" : resolvedVariant === "dismiss" ? "icon" : "md");
  const hasSurface = resolvedSize !== "auto" && !FLAT_VARIANTS.has(resolvedVariant);
  const resolvedShape = resolveShape(shape, resolvedSize, resolvedVariant);
  const surface = hasSurface ? CONTROL_SURFACE : undefined;
  const semanticFill =
    resolvedVariant === "default" || resolvedVariant === "cta" || resolvedVariant === "accent";
  const classes = cn(
    buttonVariants({ variant: resolvedVariant, size: resolvedSize }),
    resolvedVariant === "outline" ? OUTLINE_FILL : undefined,
    "press focus-ring",
    className,
  );

  return (
    <ButtonPrimitive
      data-slot="button"
      data-shape={resolvedShape}
      {...surface}
      ref={lightRef}
      data-semantic-fill={semanticFill ? "" : undefined}
      className={classes}
      {...props}
    />
  );
});

export { Button };
