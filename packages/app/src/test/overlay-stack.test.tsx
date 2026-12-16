/// <reference types="bun-types" />
import { describe, expect, test } from "bun:test";

import { resolveOverlayPresentation } from "@/components/overlays/overlay-policy";
import type { OverlayPresentation, OverlayRole } from "@/components/overlays/overlay-types";

const CONTRACT_ROLES = [
  "form",
  "quick-picker",
  "search-picker",
  "destructive-confirm",
  "contextual-detail",
  "advanced-explorer",
  "quick-action",
  "simple-select",
  "tooltip",
  "wallet-connect",
] as const satisfies readonly OverlayRole[];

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
  test("covers every contract role exactly once", () => {
    const roles = POLICY_MATRIX.map((row) => row.role);

    expect(new Set(roles).size).toBe(roles.length);
    expect([...roles].sort()).toEqual([...CONTRACT_ROLES].sort());
  });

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

  test("compact simple-select is the card sheet, desktop is native, and no select is an anchored menu", () => {
    expect(resolveOverlayPresentation("simple-select", "compact")).toBe("sheet");
    expect(resolveOverlayPresentation("simple-select", "medium")).toBe("sheet");
    expect(resolveOverlayPresentation("simple-select", "expanded")).toBe("native-select");

    for (const formFactor of ["compact", "medium", "expanded"] as const) {
      expect(resolveOverlayPresentation("simple-select", formFactor)).not.toBe("menu");
    }
  });
});
