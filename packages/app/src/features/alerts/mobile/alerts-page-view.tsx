import type { ApiDelivery } from "@/services/api/alerts";

import { AlertSheet } from "@/features/alerts/components/alert-sheet";
import { MobileAlerts } from "@/features/alerts/mobile/mobile-alerts";

interface AlertsMobileViewProps {
  readonly deliveries: readonly ApiDelivery[];
  readonly sheetOpen: boolean;
  readonly onOpenChange: (open: boolean) => void;
}

export function AlertsMobileView({ deliveries, sheetOpen, onOpenChange }: AlertsMobileViewProps) {
  return (
    <>
      <MobileAlerts
        deliveries={deliveries}
        onNewAlert={() => {
          onOpenChange(true);
        }}
      />
      <AlertSheet open={sheetOpen} onOpenChange={onOpenChange} />
    </>
  );
}
