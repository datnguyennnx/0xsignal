import { config } from "./web3";

export function loadWeb3Config(): Promise<typeof config> {
  return Promise.resolve(config);
}
