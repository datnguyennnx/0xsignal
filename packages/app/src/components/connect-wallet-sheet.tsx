import type { ReactNode } from "react";

import { MobileSheet } from "@/components/ui/sheet";

interface ConnectWalletSheetProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  readonly description: string;
  readonly children: ReactNode;
}

export function ConnectWalletSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
}: ConnectWalletSheetProps) {
  return (
    <MobileSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      detent="large"
      sheet="wallet-connect"
    >
      {children}
    </MobileSheet>
  );
}
