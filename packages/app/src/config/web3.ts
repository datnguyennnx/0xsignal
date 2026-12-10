import { http, createConfig } from "wagmi";
import { mainnet, arbitrum } from "wagmi/chains";
import { metaMask, coinbaseWallet, injected } from "wagmi/connectors";

function createWeb3Config() {
  return createConfig({
    chains: [mainnet, arbitrum],
    connectors: [
      injected(),
      metaMask({
        dapp: {
          name: "0xsignal",
          url: typeof window === "undefined" ? "https://0xsignal.app" : window.location.origin,
        },
      }),
      coinbaseWallet({}),
    ],
    transports: {
      [mainnet.id]: http(),
      [arbitrum.id]: http(),
    },
  });
}

export const config = /* @__PURE__ */ createWeb3Config();

declare module "wagmi" {
  interface Register {
    config: typeof config;
  }
}
