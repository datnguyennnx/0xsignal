import { useCallback, useState } from "react";

import { type MobileAccountEntry, type MobilePositionTabValue } from "./mobile-positions-tabs";
import { isMobilePositionTab, MOBILE_ACCOUNT_ENTRY_VIEW } from "./mobile-account-model";

interface AccountViewOptions {
  entry?: MobileAccountEntry | undefined;
  onOpen?: ((entry: MobileAccountEntry) => void) | undefined;
  onClose?: (() => void) | undefined;
}

export interface AccountViewController {
  readonly entry: MobileAccountEntry | null;
  readonly view: MobilePositionTabValue | null;
  open(entry: MobileAccountEntry): void;
  close(): void;
  select(value: unknown): boolean;
}

export function useAccountView(options: AccountViewOptions = {}): AccountViewController {
  const { entry: entryOption, onOpen, onClose } = options;
  const [localEntry, setLocalEntry] = useState<MobileAccountEntry | null>(null);
  const [selectedView, setSelectedView] = useState<MobilePositionTabValue | null>(null);

  const entry = entryOption ?? localEntry;
  const baseView = entry === null ? null : MOBILE_ACCOUNT_ENTRY_VIEW[entry];
  const view = selectedView ?? baseView;

  const open = useCallback(
    (next: MobileAccountEntry) => {
      setSelectedView(null);
      if (onOpen !== undefined) {
        onOpen(next);
        return;
      }
      setLocalEntry(next);
    },
    [onOpen],
  );

  const close = useCallback(() => {
    setSelectedView(null);
    if (onClose !== undefined) {
      onClose();
      return;
    }
    setLocalEntry(null);
  }, [onClose]);

  const select = useCallback((value: unknown): boolean => {
    if (!isMobilePositionTab(value)) return false;
    setSelectedView(value);
    return true;
  }, []);

  return { entry, view, open, close, select };
}
