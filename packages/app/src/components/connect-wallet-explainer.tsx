import { ArrowUpRight, KeyRound, Wallet } from "lucide-react";

const WALLETS_URL = "https://ethereum.org/en/wallets/find-wallet/";

const EXPLAINER_ITEMS = [
  {
    icon: Wallet,
    title: "Your onchain account",
    body: "We read your public address. We can't move your funds.",
  },
  {
    icon: KeyRound,
    title: "A free signature, not a transaction",
    body: "Sign a message to prove it's yours. No gas, no transaction.",
  },
];

export function ConnectWalletExplainer() {
  return (
    <aside aria-label="About wallets" className="flex max-w-(--measure-form) flex-col gap-6">
      <h2 className="type-title leading-tight font-semibold text-balance">What is a wallet?</h2>
      <ul className="flex flex-col gap-5">
        {EXPLAINER_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.title} className="flex gap-3">
              <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
              <div className="flex min-w-0 flex-col gap-1">
                <h3 className="type-control leading-snug font-medium">{item.title}</h3>
                <p className="type-body leading-relaxed text-pretty text-muted-foreground">
                  {item.body}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      <a
        href={WALLETS_URL}
        target="_blank"
        rel="noreferrer"
        className="motion-control inline-flex min-h-(--control-h) items-center gap-1 self-start rounded-control type-control font-medium text-foreground hover:underline focus-ring"
      >
        Get a wallet
        <ArrowUpRight aria-hidden="true" className="size-icon" />
      </a>
    </aside>
  );
}
