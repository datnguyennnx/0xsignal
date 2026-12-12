import { useEffect, useRef, useState } from "react";

import {
  AlertsLoadingView,
  AlertsSignedOutView,
} from "@/features/alerts/components/alerts-page-states";
import { AlertsDesktopView } from "@/features/alerts/components/alerts-page-views";
import { AlertsMobileView } from "@/features/alerts/mobile/alerts-page-view";
import {
  useAlertDeliveries,
  useMarkDeliveriesSeen,
} from "@/features/alerts/hooks/use-alert-deliveries";
import { useFormFactor } from "@/lib/form-factor";
import { useAuthStore } from "@/stores/use-auth-store";

export function AlertsPage() {
  const [sheetOpen, setSheetOpen] = useState(false);
  const markSeen = useMarkDeliveriesSeen().mutate;
  const { state } = useAlertDeliveries();
  const unread = state.status === "ready" ? state.data.unread : 0;
  const seenRequested = useRef(false);
  const isAuthenticated = useAuthStore((store) => store.isAuthenticated);
  const authLoading = useAuthStore((store) => store.isLoading);
  const formFactor = useFormFactor();
  const mobile = formFactor !== "expanded";

  useEffect(() => {
    if (unread === 0 || seenRequested.current) return;
    seenRequested.current = true;
    markSeen();
  }, [unread, markSeen]);

  if (authLoading) return <AlertsLoadingView mobile={mobile} />;
  if (!isAuthenticated) return <AlertsSignedOutView mobile={mobile} />;

  const deliveries = state.status === "ready" ? state.data.deliveries : [];
  if (mobile) {
    return (
      <AlertsMobileView deliveries={deliveries} sheetOpen={sheetOpen} onOpenChange={setSheetOpen} />
    );
  }

  return <AlertsDesktopView sheetOpen={sheetOpen} onOpenChange={setSheetOpen} />;
}
