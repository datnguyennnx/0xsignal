import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AlertSheet } from "@/features/alerts/components/alert-sheet";
import { AlertsManager } from "@/features/alerts/components/alerts-manager";
import { DeliveryPanel } from "@/features/alerts/components/delivery-panel";

const PAGE_FRAME = "container-fluid flex flex-col gap-section";

interface AlertsSheetProps {
  readonly sheetOpen: boolean;
  readonly onOpenChange: (open: boolean) => void;
}

export function AlertsDesktopView({ sheetOpen, onOpenChange }: AlertsSheetProps) {
  return (
    <div className={PAGE_FRAME}>
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="type-title font-semibold tracking-(--tracking-title) text-balance">
            Alerts
          </h1>
          <Button
            variant="outline"
            onClick={() => {
              onOpenChange(true);
            }}
          >
            <Plus aria-hidden="true" />
            New alert
          </Button>
        </div>
        <p className="type-data text-muted-foreground">
          In-app alerts, plus Telegram when connected.
        </p>
      </div>

      <DeliveryPanel />

      <AlertsManager />

      <AlertSheet open={sheetOpen} onOpenChange={onOpenChange} />
    </div>
  );
}
