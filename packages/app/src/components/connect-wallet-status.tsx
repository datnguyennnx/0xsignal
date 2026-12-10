import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { WalletCoinbase, WalletMetamask } from "@web3icons/react";

import {
  WALLET_INSTALL_URLS,
  WALLET_LABELS,
  type ConnectStatus,
  type WalletId,
} from "@/components/connect-wallet-utils";

type ActiveConnectStatus = Exclude<ConnectStatus, { kind: "idle" }>;

interface ConnectWalletStatusProps {
  status: ActiveConnectStatus;
}

const HEADING_CLASS = "type-title leading-tight font-semibold text-balance";
const BODY_CLASS = "type-body leading-relaxed text-pretty text-muted-foreground";
const INSTALL_LINK_CLASS =
  "motion-control inline-flex h-(--control-h-cta) w-full shrink-0 items-center justify-center gap-(--control-gap) [--ctl-h:var(--control-h-cta)] border border-transparent bg-primary bg-clip-padding px-(--control-px) type-control font-medium whitespace-nowrap text-primary-foreground select-none press focus-ring hover:bg-primary/80";

function WalletIcon({ wallet }: { wallet: WalletId }) {
  const Icon = wallet === "metamask" ? WalletMetamask : WalletCoinbase;
  return <Icon size={56} aria-hidden="true" />;
}

function StatusPanel({ children }: { children: ReactNode }) {
  return (
    <section
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The panel holds headings and links, which <output> (phrasing content) cannot contain.
      role="status"
      aria-live="polite"
      className="m-auto flex w-full max-w-(--measure-form) flex-col items-center gap-4 text-center"
    >
      {children}
    </section>
  );
}

export function ConnectWalletStatus({ status }: ConnectWalletStatusProps) {
  const label = WALLET_LABELS[status.wallet];

  if (status.kind === "connecting") {
    return (
      <StatusPanel>
        <WalletIcon wallet={status.wallet} />
        <div className="flex flex-col items-center gap-2">
          <div className="flex items-center gap-2">
            <Loader2 aria-hidden="true" className="size-icon animate-spin" />
            <h2 className={HEADING_CLASS}>Opening {label}…</h2>
          </div>
          <p className={BODY_CLASS}>Confirm in the {label} extension.</p>
        </div>
      </StatusPanel>
    );
  }

  if (status.kind === "missing") {
    return (
      <StatusPanel>
        <WalletIcon wallet={status.wallet} />
        <div className="flex flex-col items-center gap-2">
          <h2 className={HEADING_CLASS}>{label} isn&apos;t installed</h2>
          <p className={BODY_CLASS}>Install the {label} extension, then try again.</p>
        </div>
        <a
          href={WALLET_INSTALL_URLS[status.wallet]}
          target="_blank"
          rel="noreferrer"
          data-shape="capsule"
          className={INSTALL_LINK_CLASS}
        >
          Install {label}
        </a>
      </StatusPanel>
    );
  }

  return (
    <StatusPanel>
      <WalletIcon wallet={status.wallet} />
      <div className="flex flex-col items-center gap-2">
        <h2 className={HEADING_CLASS}>Couldn&apos;t connect to {label}</h2>
        <p className={BODY_CLASS}>Try again from the wallet list.</p>
      </div>
    </StatusPanel>
  );
}
