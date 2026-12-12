import type { FormFactor } from "@/lib/form-factor";

import type { OverlayPresentation, OverlayRole } from "./overlay-types";

const PRESENTATION_BY_ROLE = {
  form: { compact: "sheet", medium: "sheet", expanded: "dialog" },
  "quick-picker": { compact: "action-sheet", medium: "action-sheet", expanded: "popover" },
  "search-picker": { compact: "full-sheet", medium: "full-sheet", expanded: "dialog" },
  "destructive-confirm": {
    compact: "alert-dialog",
    medium: "alert-dialog",
    expanded: "alert-dialog",
  },
  "contextual-detail": { compact: "full-sheet", medium: "full-sheet", expanded: "route" },
  "advanced-explorer": { compact: "full-sheet", medium: "full-sheet", expanded: "dialog" },
  "quick-action": { compact: "action-sheet", medium: "action-sheet", expanded: "popover" },
  "simple-select": {
    compact: "native-select",
    medium: "native-select",
    expanded: "native-select",
  },
  tooltip: { compact: "inline", medium: "inline", expanded: "inline" },
  "wallet-connect": { compact: "full-sheet", medium: "full-sheet", expanded: "dialog" },
} satisfies Record<OverlayRole, Record<FormFactor, OverlayPresentation>>;

export function resolveOverlayPresentation(
  role: OverlayRole,
  formFactor: FormFactor,
): OverlayPresentation {
  return PRESENTATION_BY_ROLE[role][formFactor];
}
