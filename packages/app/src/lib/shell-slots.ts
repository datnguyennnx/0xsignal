import type { ComponentType, ReactNode } from "react";

import type { PanelComponentProps, SidePanelPresentation } from "@/components/side-panel-types";

export interface PanelSlot {
  readonly kind: string;
  readonly title: string;
  readonly priority: number;
  readonly mobilePresentation?: SidePanelPresentation;
  readonly load: () => Promise<{ readonly default: ComponentType<PanelComponentProps> }>;
}

export interface AccountBannerSlot {
  readonly priority: number;
  readonly label: (address: string) => string;
  readonly actionLabel: string;
  readonly actionPath: string;
}

export interface WalletDialogDestinationSlot {
  readonly priority: number;
  readonly path: (address: string) => string;
}

export interface HeaderActionSlot {
  readonly id: string;
  readonly priority: number;
  readonly render: () => ReactNode;
}

interface Registered<T> {
  readonly contribution: T;
  readonly order: number;
}

export interface ShellSlotStore {
  registerPanel(contribution: PanelSlot): void;
  registerAccountBanner(contribution: AccountBannerSlot): void;
  registerWalletDialogDestination(contribution: WalletDialogDestinationSlot): void;
  registerHeaderAction(contribution: HeaderActionSlot): void;
  panels(): readonly PanelSlot[];
  accountBanner(): AccountBannerSlot | undefined;
  walletDialogDestination(): WalletDialogDestinationSlot | undefined;
  headerActions(): readonly HeaderActionSlot[];
}

function ordered<T extends { readonly priority: number }>(
  entries: readonly Registered<T>[],
): readonly T[] {
  return entries
    .toSorted(
      (left, right) =>
        left.contribution.priority - right.contribution.priority || left.order - right.order,
    )
    .map((entry) => entry.contribution);
}

export function createShellSlotStore(): ShellSlotStore {
  const panelEntries: Registered<PanelSlot>[] = [];
  const accountBannerEntries: Registered<AccountBannerSlot>[] = [];
  const walletDestinationEntries: Registered<WalletDialogDestinationSlot>[] = [];
  const headerActionEntries: Registered<HeaderActionSlot>[] = [];
  let nextOrder = 0;

  const record = <T>(target: Registered<T>[], contribution: T): void => {
    target.push({ contribution, order: nextOrder });
    nextOrder += 1;
  };

  return {
    registerPanel: (contribution) => {
      record(panelEntries, contribution);
    },
    registerAccountBanner: (contribution) => {
      record(accountBannerEntries, contribution);
    },
    registerWalletDialogDestination: (contribution) => {
      record(walletDestinationEntries, contribution);
    },
    registerHeaderAction: (contribution) => {
      record(headerActionEntries, contribution);
    },
    panels: () => ordered(panelEntries),
    accountBanner: () => ordered(accountBannerEntries)[0],
    walletDialogDestination: () => ordered(walletDestinationEntries)[0],
    headerActions: () => ordered(headerActionEntries),
  };
}

export const shellSlots = createShellSlotStore();

export function registerPanel(contribution: PanelSlot): PanelSlot {
  shellSlots.registerPanel(contribution);
  return contribution;
}

export function registerAccountBanner(contribution: AccountBannerSlot): AccountBannerSlot {
  shellSlots.registerAccountBanner(contribution);
  return contribution;
}

export function registerWalletDialogDestination(
  contribution: WalletDialogDestinationSlot,
): WalletDialogDestinationSlot {
  shellSlots.registerWalletDialogDestination(contribution);
  return contribution;
}

export function registerHeaderAction(contribution: HeaderActionSlot): HeaderActionSlot {
  shellSlots.registerHeaderAction(contribution);
  return contribution;
}

export function panels(): readonly PanelSlot[] {
  return shellSlots.panels();
}

export function accountBanner(): AccountBannerSlot | undefined {
  return shellSlots.accountBanner();
}

export function walletDialogDestination(): WalletDialogDestinationSlot | undefined {
  return shellSlots.walletDialogDestination();
}

export function headerActions(): readonly HeaderActionSlot[] {
  return shellSlots.headerActions();
}
