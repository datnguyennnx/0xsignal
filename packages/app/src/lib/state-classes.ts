export const SELECTED_CARD_CLASS = "text-foreground shadow-(--selected-shadow)";

export function toneClass(value: number): string {
  return value >= 0 ? "text-gain" : "text-loss";
}
