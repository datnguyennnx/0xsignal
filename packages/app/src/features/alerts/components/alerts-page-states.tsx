import { openConnectWallet, warmConnectDialog } from "@/components/connect-wallet-loader";
import { MobileEmptyState } from "@/components/mobile/mobile-empty-state";
import { Button } from "@/components/ui/button";
import { CONNECT_WALLET_KEYS } from "@/stores/use-app-store";

import { ALERTS_SIGNED_OUT_COPY } from "../lib/alert-format";
import { AlertsAuthLoading, AlertsSignedOut } from "./alerts-manager";

const PAGE_FRAME = "container-fluid flex flex-col gap-section";
const MOBILE_PAGE_FRAME = "container-fluid flex min-h-full flex-col gap-stack";

export function AlertsLoadingView({ mobile }: { readonly mobile: boolean }) {
  if (!mobile) {
    return (
      <div className={PAGE_FRAME}>
        <AlertsAuthLoading />
      </div>
    );
  }

  return (
    <div className={MOBILE_PAGE_FRAME}>
      <AlertsAuthLoading />
    </div>
  );
}

export function AlertsSignedOutView({ mobile }: { readonly mobile: boolean }) {
  if (!mobile) {
    return (
      <div className={PAGE_FRAME}>
        <AlertsSignedOut />
      </div>
    );
  }

  return (
    <div className={MOBILE_PAGE_FRAME}>
      <MobileEmptyState
        title={ALERTS_SIGNED_OUT_COPY.title}
        description={ALERTS_SIGNED_OUT_COPY.description}
        action={
          <Button
            variant="outline"
            className="hit-area"
            onPointerDown={warmConnectDialog}
            onTouchStart={warmConnectDialog}
            onClick={() => {
              openConnectWallet(CONNECT_WALLET_KEYS.nav);
            }}
          >
            Sign In
          </Button>
        }
      />
    </div>
  );
}
