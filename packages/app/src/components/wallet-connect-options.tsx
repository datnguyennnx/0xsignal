import type { CSSProperties, ReactNode } from "react";
import { WalletCoinbase, WalletMetamask } from "@web3icons/react";

import { WALLET_LABELS, type WalletId } from "@/components/connect-wallet-utils";
import { surfaceAttrs } from "@/components/surface/surface-attrs";
import { useLightRef } from "@/lib/light/use-light-ref";

export type { ConnectStatus, WalletId } from "@/components/connect-wallet-utils";
export { walletIdForConnector } from "@/components/connect-wallet-utils";

const WALLET_ICONS = {
  metamask: WalletMetamask,
  coinbase: WalletCoinbase,
} as const;

const CONTROL_SURFACE = surfaceAttrs({ role: "control" });

export const CONNECT_ICON_TILE_CLASS =
  "flex size-(--ctl-sm) shrink-0 items-center justify-center rounded-control";

const ROW_CLASS =
  "motion-control flex min-h-(--control-h-cta) w-full cursor-pointer items-center gap-(--control-gap) px-(--control-px) py-(--control-gap) text-left text-foreground focus-ring data-active:text-(--selected-ink) disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-(--state-disabled-opacity)";

export interface ConnectOptionRowProps {
  readonly index: number;
  readonly selected: boolean;
  readonly disabled?: boolean;
  readonly tabIndex: number;
  readonly buttonRef: (node: HTMLButtonElement | null) => void;
  readonly onSelect: () => void;
  readonly onFocus: () => void;
  readonly children: ReactNode;
}

export function ConnectOptionRow({
  index,
  selected,
  disabled = false,
  tabIndex,
  buttonRef,
  onSelect,
  onFocus,
  children,
}: ConnectOptionRowProps) {
  const lightRef = useLightRef();
  const staggerStyle: CSSProperties & Record<`--${string}`, string> = {
    "--i": String(index),
  };

  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      data-active={selected ? "" : undefined}
      {...CONTROL_SURFACE}
      ref={(node) => {
        const cleanup = lightRef(node);
        buttonRef(node);
        return cleanup;
      }}
      data-shape="rect"
      tabIndex={tabIndex}
      disabled={disabled}
      style={staggerStyle}
      className={`${ROW_CLASS} state-enter connect-option-enter`}
      onClick={onSelect}
      onFocus={onFocus}
    >
      {children}
    </button>
  );
}

export function WalletOptionRow({
  wallet,
  ...row
}: { readonly wallet: WalletId } & Omit<ConnectOptionRowProps, "children">) {
  const Icon = WALLET_ICONS[wallet];

  return (
    <ConnectOptionRow {...row}>
      <span className={CONNECT_ICON_TILE_CLASS}>
        <Icon size={32} aria-hidden="true" className="size-(--icon-lg)" />
      </span>
      <span className="min-w-0 flex-1 truncate type-control font-medium">
        {WALLET_LABELS[wallet]}
      </span>
    </ConnectOptionRow>
  );
}
