import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AlertSheet } from "@/features/alerts/components/alert-sheet";
import {
  AlertsAuthLoading,
  AlertsManager,
  AlertsSignedOut,
} from "@/features/alerts/components/alerts-manager";
import { DeliveryPanel } from "@/features/alerts/components/delivery-panel";
import {
  useAlertDeliveries,
  useMarkDeliveriesSeen,
} from "@/features/alerts/hooks/use-alert-deliveries";
import { useAuthStore } from "@/stores/use-auth-store";

const PAGE_FRAME = "container-fluid flex flex-col gap-section";

export function AlertsPage() {
  const [sheetOpen, setSheetOpen] = useState(false);
  const markSeen = useMarkDeliveriesSeen().mutate;
  const { state } = useAlertDeliveries();
  const unread = state.status === "ready" ? state.data.unread : 0;
  const seenRequested = useRef(false);
  const isAuthenticated = useAuthStore((store) => store.isAuthenticated);
  const authLoading = useAuthStore((store) => store.isLoading);

  useEffect(() => {
    if (unread === 0 || seenRequested.current) return;
    seenRequested.current = true;
    markSeen();
  }, [unread, markSeen]);

  if (authLoading) {
    return (
      <div className={PAGE_FRAME}>
        <AlertsAuthLoading />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className={PAGE_FRAME}>
        <AlertsSignedOut />
      </div>
    );
  }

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
              setSheetOpen(true);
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

      <AlertSheet open={sheetOpen} onOpenChange={setSheetOpen} />
    </div>
  );
}
