/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { resolveOverlayPresentation } from "@/components/overlays/overlay-policy";
import type { OverlayPresentation, OverlayRole } from "@/components/overlays/overlay-types";

interface PolicyRow {
  readonly role: OverlayRole;
  readonly compact: OverlayPresentation;
  readonly medium: OverlayPresentation;
  readonly expanded: OverlayPresentation;
}

const POLICY_MATRIX: readonly PolicyRow[] = [
  { role: "form", compact: "sheet", medium: "sheet", expanded: "dialog" },
  { role: "quick-picker", compact: "action-sheet", medium: "action-sheet", expanded: "popover" },
  { role: "search-picker", compact: "full-sheet", medium: "full-sheet", expanded: "dialog" },
  {
    role: "destructive-confirm",
    compact: "alert-dialog",
    medium: "alert-dialog",
    expanded: "alert-dialog",
  },
  {
    role: "contextual-detail",
    compact: "full-sheet",
    medium: "full-sheet",
    expanded: "route",
  },
  {
    role: "advanced-explorer",
    compact: "full-sheet",
    medium: "full-sheet",
    expanded: "dialog",
  },
  { role: "quick-action", compact: "action-sheet", medium: "action-sheet", expanded: "popover" },
  {
    role: "simple-select",
    compact: "sheet",
    medium: "sheet",
    expanded: "native-select",
  },
  { role: "tooltip", compact: "inline", medium: "inline", expanded: "inline" },
  { role: "wallet-connect", compact: "full-sheet", medium: "full-sheet", expanded: "dialog" },
];

describe("resolveOverlayPresentation", () => {
  test("maps every role at compact, medium and expanded", () => {
    for (const row of POLICY_MATRIX) {
      expect([row.role, resolveOverlayPresentation(row.role, "compact")]).toEqual([
        row.role,
        row.compact,
      ]);
      expect([row.role, resolveOverlayPresentation(row.role, "medium")]).toEqual([
        row.role,
        row.medium,
      ]);
      expect([row.role, resolveOverlayPresentation(row.role, "expanded")]).toEqual([
        row.role,
        row.expanded,
      ]);
    }
  });
});
