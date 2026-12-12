import { openConnectWallet } from "@/components/connect-wallet-loader";
import { MobileEmptyState } from "@/components/mobile/mobile-empty-state";
import { Button } from "@/components/ui/button";
import { AlertsAuthLoading, AlertsSignedOut } from "@/features/alerts/components/alerts-manager";
import { CONNECT_WALLET_KEYS } from "@/stores/use-app-store";

const PAGE_FRAME = "container-fluid flex flex-col gap-section";
const MOBILE_PAGE_FRAME = "container-fluid flex min-h-full flex-col";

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
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <div className="w-full max-w-sm">
          <AlertsAuthLoading />
        </div>
      </div>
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
        title="Sign in to view your alerts"
        description="Sign in to create alert rules and choose where they're delivered."
        action={
          <Button
            variant="outline"
            className="hit-area"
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
