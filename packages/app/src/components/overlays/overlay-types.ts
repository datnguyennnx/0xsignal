import type { ReactNode } from "react";

export type OverlayRole =
  | "form"
  | "quick-picker"
  | "search-picker"
  | "destructive-confirm"
  | "contextual-detail"
  | "advanced-explorer"
  | "quick-action"
  | "simple-select"
  | "tooltip"
  | "wallet-connect";

export type OverlayPresentation =
  | "sheet"
  | "full-sheet"
  | "dialog"
  | "alert-dialog"
  | "action-sheet"
  | "popover"
  | "route"
  | "native-select"
  | "inline";

export interface OverlayEntry {
  readonly id: string;
  readonly role: OverlayRole;
  readonly presentation: OverlayPresentation;
  readonly parentId?: string;
  readonly dismissible?: boolean;
  readonly content?: ReactNode;
}
