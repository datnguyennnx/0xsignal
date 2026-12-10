import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { WalletCoinbase, WalletMetamask } from "@web3icons/react";

import {
  WALLET_INSTALL_URLS,
  WALLET_LABELS,
  type ConnectStatus,
  type WalletId,
} from "@/components/connect-wallet-utils";
import { Button } from "@/components/ui/button";
import { CONNECT_ICON_TILE_CLASS } from "@/components/wallet-connect-options";
import { truncateAddress } from "@/core/utils/address";
import { useAuthStore } from "@/stores/use-auth-store";

type ActiveConnectStatus = Exclude<ConnectStatus, { kind: "idle" }>;

const HEADING_CLASS = "type-title font-semibold text-balance";
const BODY_CLASS = "type-body text-pretty text-muted-foreground";

function WalletIcon({ wallet }: { wallet: WalletId }) {
  const Icon = wallet === "metamask" ? WalletMetamask : WalletCoinbase;
  return (
    <span className={CONNECT_ICON_TILE_CLASS}>
      <Icon size={32} aria-hidden="true" className="size-(--icon-lg)" />
    </span>
  );
}

function StatusPanel({ children }: { children: ReactNode }) {
  return (
    <div className="m-auto flex w-full max-w-(--measure-form) flex-col items-center gap-(--space-3) text-center">
      {children}
    </div>
  );
}

function StatusHeading({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center justify-center gap-2">
      <Loader2 aria-hidden="true" className="size-icon animate-spin" />
      <h3 className={HEADING_CLASS}>{children}</h3>
    </div>
  );
}

export function WalletLinkSummary({
  address,
  wallet,
  showLabel = true,
}: {
  readonly address: string;
  readonly wallet?: WalletId | undefined;
  readonly showLabel?: boolean;
}) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const hasLinkedWallet = useAuthStore((state) => state.hasLinkedWallet);
  const linked = isAuthenticated && hasLinkedWallet;

  return (
    <div className="flex flex-col gap-1">
      {showLabel && (
        <p className="type-label text-muted-foreground">
          Connected wallet{wallet === undefined ? "" : ` · ${WALLET_LABELS[wallet]}`}
        </p>
      )}
      <p className="truncate type-control font-medium">{truncateAddress(address)}</p>
      <p className="type-label text-muted-foreground">
        {linked ? "Linked to your account" : "Not linked to your account"}
      </p>
    </div>
  );
}

export function ConnectedWalletDetail({
  wallet,
  address,
}: {
  readonly wallet: WalletId;
  readonly address: string;
}) {
  return (
    <StatusPanel>
      <WalletIcon wallet={wallet} />
      <h3 className={HEADING_CLASS}>Wallet connected</h3>
      <WalletLinkSummary address={address} wallet={wallet} showLabel={false} />
    </StatusPanel>
  );
}

export function WalletIntro({
  wallet,
  onConnect,
}: {
  readonly wallet: WalletId;
  readonly onConnect: () => void;
}) {
  const label = WALLET_LABELS[wallet];

  return (
    <StatusPanel>
      <WalletIcon wallet={wallet} />
      <h3 className={HEADING_CLASS}>Connect {label}</h3>
      <p className={BODY_CLASS}>Confirm the connection in the {label} extension.</p>
      <Button variant="secondary" size="md" onClick={onConnect}>
        Connect
      </Button>
    </StatusPanel>
  );
}

export function ConnectWalletStatus({
  status,
  onRetry,
}: {
  readonly status: ActiveConnectStatus;
  readonly onRetry: () => void;
}) {
  const label = WALLET_LABELS[status.wallet];

  if (status.kind === "connecting") {
    return (
      <StatusPanel>
        <WalletIcon wallet={status.wallet} />
        <StatusHeading>Opening {label}…</StatusHeading>
        <p className={BODY_CLASS}>Confirm connection in the extension.</p>
        <Button variant="secondary" size="md" onClick={onRetry}>
          Retry
        </Button>
      </StatusPanel>
    );
  }

  if (status.kind === "linking") {
    return (
      <StatusPanel>
        <WalletIcon wallet={status.wallet} />
        <StatusHeading>Linking {label}…</StatusHeading>
        <p className={BODY_CLASS}>Sign the message in {label} to prove the wallet is yours.</p>
      </StatusPanel>
    );
  }

  if (status.kind === "missing") {
    return (
      <StatusPanel>
        <WalletIcon wallet={status.wallet} />
        <h3 className={HEADING_CLASS}>{label} isn&apos;t installed</h3>
        <p className={BODY_CLASS}>Install the {label} extension, then try again.</p>
        <Button
          variant="secondary"
          size="md"
          nativeButton={false}
          render={
            <a href={WALLET_INSTALL_URLS[status.wallet]} target="_blank" rel="noreferrer">
              Install {label}
            </a>
          }
        />
        <Button variant="outline" size="md" onClick={onRetry}>
          Retry
        </Button>
      </StatusPanel>
    );
  }

  return (
    <StatusPanel>
      <WalletIcon wallet={status.wallet} />
      <h3 className={HEADING_CLASS}>Couldn&apos;t connect to {label}</h3>
      <p className={BODY_CLASS}>Check the extension and try again.</p>
      <Button variant="secondary" size="md" onClick={onRetry}>
        Retry
      </Button>
    </StatusPanel>
  );
}
