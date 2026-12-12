import type { ReactNode } from "react";
import { cn } from "cn";

import { Button } from "@/components/ui/button";

import { MobileSheet } from "@/components/ui/sheet";

export interface ActionSheetAction {
  readonly id: string;
  readonly label: string;
  readonly onSelect: () => void;
  readonly destructive?: boolean;
  readonly disabled?: boolean;
}

export interface ActionSheetProps {
  readonly open: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly title?: ReactNode;
  readonly description?: ReactNode;
  readonly actions: readonly ActionSheetAction[];
  readonly children?: ReactNode;
}

const BODY_CLASS = "flex flex-col gap-(--space-3)";
const ACTION_LIST_CLASS = "flex flex-col gap-(--space-1)";
const ACTION_CLASS = "w-full justify-start";
const CANCEL_CLASS = "w-full justify-center";

export function ActionSheet({
  open,
  onOpenChange,
  title,
  description,
  actions,
  children,
}: ActionSheetProps) {
  const select = (action: ActionSheetAction): void => {
    if (action.disabled === true) return;
    action.onSelect();
    onOpenChange?.(false);
  };

  const cancel = (): void => {
    onOpenChange?.(false);
  };

  return (
    <MobileSheet
      open={open}
      {...(onOpenChange === undefined ? {} : { onOpenChange })}
      title={title}
      description={description}
    >
      <div data-presentation="action-sheet" className={BODY_CLASS}>
        {children}
        <div className={ACTION_LIST_CLASS}>
          {actions.map((action) => (
            <Button
              key={action.id}
              type="button"
              variant="ghost"
              className={cn(ACTION_CLASS, action.destructive === true && "text-destructive")}
              data-destructive={action.destructive === true ? "true" : undefined}
              disabled={action.disabled === true}
              onClick={() => {
                select(action);
              }}
            >
              {action.label}
            </Button>
          ))}
        </div>
        <Button type="button" variant="ghost" className={CANCEL_CLASS} onClick={cancel}>
          Cancel
        </Button>
      </div>
    </MobileSheet>
  );
}
