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
    <aside aria-label="About wallets" className="flex max-w-[24rem] flex-col gap-6">
      <h2 className="text-lg leading-tight font-semibold text-balance">What is a wallet?</h2>
      <ul className="flex flex-col gap-5">
        {EXPLAINER_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.title} className="flex gap-3">
              <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
              <div className="flex min-w-0 flex-col gap-1">
                <h3 className="text-[0.9375rem] leading-snug font-medium">{item.title}</h3>
                <p className="text-[0.875rem] leading-relaxed text-pretty text-muted-foreground">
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
        className="inline-flex min-h-11 items-center gap-1 self-start rounded-control text-[0.875rem] font-medium text-foreground transition-colors duration-150 hover:underline focus-ring"
      >
        Get a wallet
        <ArrowUpRight aria-hidden="true" className="size-[0.875rem]" />
      </a>
    </aside>
  );
}
