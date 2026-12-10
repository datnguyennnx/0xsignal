import { useId } from "react";
import { ArrowUpRight } from "lucide-react";

const WALLETS_URL = "https://ethereum.org/en/wallets/find-wallet/";

export function ConnectWalletExplainer() {
  const walletHeadingId = useId();
  const accountHeadingId = useId();

  return (
    <aside
      aria-label="About wallets"
      className="flex max-w-(--measure-form) flex-col gap-(--space-3)"
    >
      <section aria-labelledby={walletHeadingId} className="flex flex-col gap-(--control-gap)">
        <h2 id={walletHeadingId} className="type-title font-semibold text-balance">
          Connect a wallet to trade
        </h2>
        <p className="type-body text-pretty text-muted-foreground">
          Your wallet holds your funds and signs your orders. We only read the public address and
          cannot move your funds; proving ownership is a free signature, not a transaction.
        </p>
        <a
          href={WALLETS_URL}
          target="_blank"
          rel="noreferrer"
          className="motion-control inline-flex min-h-(--control-h) items-center gap-1 self-start rounded-control type-control font-medium text-foreground hover:underline focus-ring"
        >
          Get a wallet
          <ArrowUpRight aria-hidden="true" className="size-icon" />
        </a>
      </section>
      <div
        aria-hidden="true"
        className="h-px shrink-0 bg-linear-to-r from-transparent via-foreground/10 to-transparent"
      />
      <section aria-labelledby={accountHeadingId} className="flex flex-col gap-(--control-gap)">
        <h2 id={accountHeadingId} className="type-title font-semibold text-balance">
          Sign in to keep your data
        </h2>
        <p className="type-body text-pretty text-muted-foreground">
          Google or GitHub keeps your settings, alerts and layout on your account. It is not a
          wallet: it cannot hold funds, sign orders, or move anything onchain.
        </p>
      </section>
    </aside>
  );
}
