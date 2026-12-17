/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_WALLET_CONNECT_PROJECT_ID?: string;
}

interface Window {
  ethereum?: import("viem").EIP1193Provider;
}
