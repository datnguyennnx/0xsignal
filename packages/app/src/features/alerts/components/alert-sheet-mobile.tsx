import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { MobileSheet } from "@/components/ui/sheet";

interface AlertMobileSheetProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  readonly detent: "medium" | "full";
  readonly isQuick: boolean;
  readonly fields: ReactNode;
  readonly canArm: boolean;
  readonly isPending: boolean;
  readonly quickLimitReached: boolean;
  readonly onShowFull: () => void;
  readonly onSubmit: () => void;
}

export function AlertMobileSheet({
  open,
  onOpenChange,
  title,
  detent,
  isQuick,
  fields,
  canArm,
  isPending,
  quickLimitReached,
  onShowFull,
  onSubmit,
}: AlertMobileSheetProps) {
  return (
    <MobileSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      detent={detent}
      sheet="alert"
    >
      <div className="flex flex-col gap-stack pb-2 [&_fieldset]:grid-cols-1!">
        {fields}
        <div className="grid w-full grid-cols-2 gap-field">
          {isQuick ? (
            <>
              <Button
                variant="ghost"
                size="md"
                shape="capsule"
                className="hit-area w-full"
                onClick={onShowFull}
              >
                More options
              </Button>
              <Button
                variant="cta"
                size="md"
                shape="capsule"
                className="hit-area w-full"
                disabled={!canArm || isPending || quickLimitReached}
                onClick={onSubmit}
              >
                {isPending ? "Arming…" : quickLimitReached ? "Limit reached" : "Arm alert"}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="secondary"
                size="md"
                shape="capsule"
                className="hit-area w-full"
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="cta"
                size="md"
                shape="capsule"
                className="hit-area w-full"
                disabled={!canArm || isPending}
                onClick={onSubmit}
              >
                {isPending ? "Arming…" : "Arm alert"}
              </Button>
            </>
          )}
        </div>
      </div>
    </MobileSheet>
  );
}
