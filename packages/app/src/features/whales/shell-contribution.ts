import { truncateAddress } from "@/core/utils/address";
import { PANEL_KINDS } from "@/lib/side-panel-params";
import {
  registerAccountBanner,
  registerPanel,
  registerWalletDialogDestination,
} from "@/lib/shell-slots";

export const whaleAccountBanner = registerAccountBanner({
  priority: 10,
  label: truncateAddress,
  actionLabel: "Exit read-only",
  actionPath: "/portfolio",
});

export const whaleWalletDestination = registerWalletDialogDestination({
  priority: 10,
  path: (address) => `/whales/${address}`,
});

export const whaleCoinPanel = registerPanel({
  kind: PANEL_KINDS.coinContext.kind,
  title: "Coin market",
  priority: 20,
  load: () =>
    import("./components/coin-context-panel").then((module) => ({
      default: module.CoinContextPanel,
    })),
});
